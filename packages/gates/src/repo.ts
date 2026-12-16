import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CheckContext, CheckSpec } from './registry'

/**
 * The repo-relative files that exist: tracked, and untracked but not ignored, so a new file fails
 * a gate before it is committed.
 */
export function listedPaths(root: string): string[] {
  const out = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024
    }
  )
  return [...new Set(out.split('\0'))].filter(path => path && existsSync(join(root, path)))
}

/** Lines in `text` as `wc -l` counts them, plus a final line with no newline. */
export function lineCount(text: string): number {
  if (text === '') return 0
  const newlines = text.split('\n').length - 1
  return text.endsWith('\n') ? newlines : newlines + 1
}

/** A workspace manifest, the fields the built-in gates read. */
export interface Manifest {
  readonly name?: string
  readonly scripts?: Readonly<Record<string, string>>
  readonly dependencies?: Readonly<Record<string, string>>
  readonly devDependencies?: Readonly<Record<string, string>>
  readonly overrides?: Readonly<Record<string, unknown>>
  readonly workspaces?: readonly string[] | { readonly packages?: readonly string[] }
}

const isList = (value: unknown): value is readonly string[] => Array.isArray(value)

const readJson = (path: string): Manifest => JSON.parse(readFileSync(path, 'utf8')) as Manifest

/**
 * Every workspace the root `package.json` declares, as `{ dir, manifest }` (the root itself not
 * included). A pattern is a folder (`tools`) or a folder's children (`apps/*`); a child without a
 * `package.json` is not a workspace.
 */
export function workspaces(root: string): { dir: string; manifest: Manifest }[] {
  const rootManifest = join(root, 'package.json')
  if (!existsSync(rootManifest)) return []
  const declared = readJson(rootManifest).workspaces
  const patterns: readonly string[] = isList(declared) ? declared : (declared?.packages ?? [])
  const dirs: string[] = []
  for (const pattern of patterns) {
    const clean = pattern.replace(/\/+$/, '')
    if (clean.endsWith('/*')) {
      const parent = clean.slice(0, -2)
      if (!existsSync(join(root, parent))) continue
      for (const entry of readdirSync(join(root, parent), { withFileTypes: true }).sort((a, b) =>
        a.name.localeCompare(b.name)
      )) {
        if (entry.isDirectory()) dirs.push(`${parent}/${entry.name}`)
      }
    } else if (!clean.includes('*')) {
      dirs.push(clean)
    } else {
      throw new Error(`workspace pattern "${pattern}": only "dir" and "dir/*" are read`)
    }
  }
  return [...new Set(dirs)]
    .filter(dir => existsSync(join(root, dir, 'package.json')))
    .map(dir => ({ dir, manifest: readJson(join(root, dir, 'package.json')) }))
}

/** What every built-in gate takes besides its own options: where it sits in the registry. */
export interface GateEntry {
  /** The registry id. Each gate has a default. */
  readonly id?: string
  /** Replaces the default line `--list` prints. */
  readonly guards?: string
  /** Replaces the default fix printed under a failure. */
  readonly fix?: string
  readonly areas?: readonly string[]
  readonly profiles: readonly string[]
}

/** A `CheckSpec` for a built-in gate: the entry's fields over the gate's defaults. */
export function builtinCheck(
  defaults: { readonly id: string; readonly guards: string; readonly fix: string },
  entry: GateEntry,
  run: (context: CheckContext) => number | Promise<number>
): CheckSpec {
  return {
    id: entry.id ?? defaults.id,
    guards: entry.guards ?? defaults.guards,
    fix: entry.fix ?? defaults.fix,
    profiles: entry.profiles,
    ...(entry.areas ? { areas: entry.areas } : {}),
    run
  }
}

/** Prints `problems` under `label` and returns 1, or prints `ok` and returns 0. */
export function report(
  context: CheckContext,
  label: string,
  problems: readonly string[],
  ok: string
): number {
  if (problems.length === 0) {
    context.log(`${label}: ${ok}`)
    return 0
  }
  context.error(`${label}: ${problems.length} problem(s):`)
  for (const problem of problems) context.error(`  ${problem}`)
  return 1
}
