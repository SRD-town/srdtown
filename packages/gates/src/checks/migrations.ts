import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Git } from './git'
import { gitIn } from './git'
import type { BuiltinIo } from './io'
import { printers } from './io'

/** How the `migrations` check reads a repo. */
export interface MigrationsOptions {
  /** The D1 migrations folder, relative to the root (`apps/web/migrations`). */
  readonly dir: string
  /** The branch production deploys, as `origin/<branch>`. Default `main`. */
  readonly branch?: string
}

const NAME = /^(\d{4})_[a-z0-9_]+\.sql$/

/** A statement that removes or renames what a released Worker may still read. */
const DESTRUCTIVE: readonly RegExp[] = [
  /\bdrop\s+(table|view)\b/i,
  /\balter\s+table\s+\S+\s+drop\b/i,
  /\brename\b/i
]

/** The line that records why a destructive migration is safe to ship now. */
const CONTRACT = /^--\s*contract:\s*\S/m

/** Git's blob id for `text`, as `git hash-object` computes it. */
export function blobId(text: string): string {
  const body = Buffer.from(text, 'utf8')
  return createHash('sha1').update(`blob ${body.byteLength}\0`).update(body).digest('hex')
}

/**
 * `sql` with quoted text blanked and block comments removed; line comments too unless `keep`
 * says to keep them (the `-- contract:` line is one). What the statement scan reads.
 */
export function withoutComments(sql: string, keep: { lineComments?: boolean } = {}): string {
  let out = ''
  let i = 0
  while (i < sql.length) {
    const ch = sql[i] ?? ''
    if (ch === "'" || ch === '"' || ch === '`') {
      const end = sql.indexOf(ch, i + 1)
      const stop = end < 0 ? sql.length : end + 1
      out += `${ch}${ch}`
      i = stop
    } else if (sql.startsWith('--', i)) {
      const end = sql.indexOf('\n', i)
      const stop = end < 0 ? sql.length : end
      if (keep.lineComments) out += sql.slice(i, stop)
      i = stop
    } else if (sql.startsWith('/*', i)) {
      const end = sql.indexOf('*/', i + 2)
      out += ' '
      i = end < 0 ? sql.length : end + 2
    } else {
      out += ch
      i += 1
    }
  }
  return out
}

/**
 * Every problem with `head` (name to text) against `base` (name to blob id on the production
 * branch), one line each: a merged migration changed or deleted, a new one misnamed, reusing a
 * number or numbered at or below the base's highest, or dropping or renaming without a
 * `-- contract:` line.
 */
export function migrationProblems(
  base: ReadonlyMap<string, string>,
  head: ReadonlyMap<string, string>,
  branch = 'main',
  blobOf: (name: string, text: string) => string = (_name, text) => blobId(text)
): string[] {
  const problems: string[] = []
  for (const [name, blob] of base) {
    const text = head.get(name)
    if (text === undefined) {
      problems.push(
        `${name} is on ${branch} but not here: it was deleted, or this branch is behind (merge origin/${branch})`
      )
    } else if (blobOf(name, text) !== blob) problems.push(`${name} is on ${branch} and was changed`)
  }
  const merged = [...base.keys()].map(n => n.match(NAME)?.[1]).filter(n => n !== undefined)
  const highest = merged.length === 0 ? -1 : Math.max(...merged.map(Number))
  const numbers = new Map<string, string>()
  // Merged migrations only claim their numbers: they can't be renamed, so they are never judged.
  for (const name of head.keys()) {
    const number = name.match(NAME)?.[1]
    if (base.has(name) && number !== undefined && !numbers.has(number)) numbers.set(number, name)
  }
  for (const [name, text] of head) {
    if (base.has(name)) continue
    const number = name.match(NAME)?.[1]
    if (number === undefined) {
      problems.push(`${name} is not named NNNN_snake_case.sql`)
      continue
    }
    const taken = numbers.get(number)
    if (taken) problems.push(`${name} reuses ${taken}'s number ${number}`)
    numbers.set(number, name)
    if (Number(number) <= highest) {
      problems.push(`${name} is new but numbered at or below ${branch}'s highest (${highest})`)
    }
    const destructive = DESTRUCTIVE.some(re => re.test(withoutComments(text)))
    if (destructive && !CONTRACT.test(withoutComments(text, { lineComments: true }))) {
      problems.push(
        `${name} drops or renames a table, view or column with no \`-- contract:\` line ` +
          'saying no deployed Worker still reads it'
      )
    }
  }
  return problems
}

/**
 * Name to blob id of each migration on `origin/<branch>`, or null when that ref can't be read.
 * In a shallow clone (CI's checkout) a missing ref is fetched one commit deep first; a full clone
 * is never fetched into, so a local run neither reaches the network nor makes the clone shallow.
 */
export function baseMigrations(git: Git, dir: string, branch = 'main'): Map<string, string> | null {
  const ref = `origin/${branch}`
  if (
    !git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]).ok &&
    git(['rev-parse', '--is-shallow-repository']).out === 'true'
  ) {
    git(['fetch', '--no-tags', '--quiet', '--depth=1', 'origin', `+${branch}:refs/remotes/${ref}`])
  }
  const tree = git(['ls-tree', '-z', ref, '--', `${dir.replace(/\/$/, '')}/`])
  if (!tree.ok) return null
  const base = new Map<string, string>()
  for (const line of tree.out.split('\0').filter(Boolean)) {
    const match = line.match(/^\d+ blob ([0-9a-f]+)\t(?:.*\/)?([^/]+)$/)
    if (match?.[1] && match[2]?.endsWith('.sql')) base.set(match[2], match[1])
  }
  return base
}

/**
 * The `migrations` check: D1 migrations only ever append, and append only what the live Worker
 * survives. Wrangler records each migration it ran by name and never runs it again, while every
 * test database is built from the files' current text, so an edit to a merged migration passes
 * every suite and leaves production on the old schema. Without the base ref it fails in CI and
 * skips with a notice locally; a folder the branch doesn't have yet holds only the new files'
 * names. An empty folder fails, so a wrong `dir` can't pass by finding nothing. Returns the exit code.
 */
export function runMigrations(
  root: string,
  options: MigrationsOptions,
  io: BuiltinIo = {},
  git: Git = gitIn(root)
): number {
  const { log, error } = printers(io)
  const ci = io.ci ?? Boolean(process.env.CI)
  const branch = options.branch ?? 'main'
  const full = join(root, options.dir)
  const head = new Map(
    (existsSync(full) ? readdirSync(full) : [])
      .filter(name => name.endsWith('.sql'))
      .map(name => [name, readFileSync(join(full, name), 'utf8')] as const)
  )
  const base = baseMigrations(git, options.dir, branch)
  if (base === null) {
    const why = `could not read origin/${branch}, so there is nothing to compare ${options.dir} with`
    if (ci) {
      error(`migrations: ${why}`)
      return 1
    }
    log(`migrations: SKIPPED locally: ${why} (CI runs it).`)
    return 0
  }
  if (head.size === 0) {
    error(`migrations: found no migration in ${options.dir}: is the folder right?`)
    return 1
  }
  // A checkout's bytes can differ from the blob (autocrlf, eol attributes): ask git before
  // calling a merged migration changed.
  const blobOf = (name: string, text: string): string => {
    const id = blobId(text)
    if (base.get(name) === id) return id
    const hashed = git(['hash-object', `--path=${options.dir}/${name}`, join(full, name)])
    return hashed.ok && hashed.out !== '' ? hashed.out : id
  }
  const problems = migrationProblems(base, head, branch, blobOf)
  if (problems.length > 0) {
    error(`migrations: ${problems.length} problem(s) in ${options.dir}:`)
    for (const problem of problems) error(`  ${problem}`)
    return 1
  }
  log(
    `migrations: ${base.size} migration(s) on ${branch} unchanged; ${head.size - base.size} new, each numbered after them`
  )
  return 0
}
