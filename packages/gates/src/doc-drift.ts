import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  gitignoredMatcher,
  headingSlugs,
  importsOf,
  lineOf,
  markdownIn,
  sentenceBounds,
  splitMarkdownBlocks
} from './markdown'
import type { CheckContext, CheckSpec } from './registry'
import type { GateEntry } from './repo'
import { builtinCheck, listedPaths, workspaces } from './repo'
import { assertScanFloor } from './scan'

/** One doc-drift check's verdict: `failures` empty means it holds. */
export interface DocVerdict {
  readonly ok: string
  readonly failures: readonly string[]
}

/** A doc-drift check a site adds: its id, the fix its failures print, and how to run it. */
export interface DocCheck {
  readonly id: string
  readonly fix: string
  readonly run: (root: string) => DocVerdict
}

/** How `paths` tells a backticked path from a package, ref or type. */
export interface PathRoots {
  /** First segments of a repo-rooted path. */
  readonly repo?: readonly string[]
  /** Folders that exist only inside a workspace, resolved under each one (and its `src/`). */
  readonly workspace?: readonly string[]
  /** Dependencies whose name is also a folder: `astro/config` is an import, not a path. */
  readonly imports?: readonly string[]
}

/** Size budgets for the docs an agent loads every session. */
export interface DocSizes {
  /** Characters a `CLAUDE.md`, with its `@` imports, may hold. Default 8,000. */
  readonly claudeMd?: number
  /** Characters a `.claude/rules/*.md` may hold. Default 4,000. */
  readonly rules?: number
  /** More folders whose `CLAUDE.md` is held, beside the root's and each workspace's. */
  readonly guides?: readonly string[]
  /** Docs over budget when the gate landed, held at their size: lower as they shrink, never raise. */
  readonly overBudget?: Readonly<Record<string, number>>
  /** Other docs, each held to its own budget. */
  readonly collapsed?: Readonly<Record<string, number>>
}

/** What `docDrift` reads and which checks it runs. Each built-in check runs unless set to `false`. */
export interface DocDriftOptions extends GateEntry {
  /**
   * The docs an agent follows as a description of the repo as it is: always the root's
   * `AGENTS.md`, `CLAUDE.md` and `README.md`, each workspace's `AGENTS.md` and `CLAUDE.md`, and
   * `.claude/rules/`; plus these files and every `.md` under these folders.
   */
  readonly docs?: { readonly files?: readonly string[]; readonly dirs?: readonly string[] }
  /** Folder of hook scripts read as docs (their comments). Default `.claude/hooks`. */
  readonly hooks?: string
  /** The fewest live docs to scan (see `assertScanFloor`). Default 1. */
  readonly floor?: number
  /** Every backticked repo path in a live doc or hook exists, unless the words beside it say history or a plan. */
  readonly paths?: false | PathRoots
  /** Every `bun run <script>`, `bun --filter <ws> <script>` and `bun run check <id>` in them is real. */
  readonly scripts?: false
  /** Every relative markdown link in a tracked `.md` resolves, its `#fragment` to a heading or anchor. */
  readonly links?: false
  /** Agent docs within their size budgets. Off unless given. */
  readonly size?: DocSizes
  /**
   * The gates registry: `bun run check <id>` must name one of its ids, and every path and bun
   * command in its fix hints must exist (`fixes`). A function, since the registry holds this gate.
   */
  readonly registry?: () => readonly { readonly id: string; readonly fix: string }[]
  /** A site's own doc checks, run after the built-in ones. */
  readonly extra?: readonly DocCheck[]
}

const DEFAULT_REPO_ROOTS = [
  '.claude',
  '.github',
  'apps',
  'packages',
  'tools',
  'docs',
  'test',
  'patches'
]
const DEFAULT_WORKSPACE_ROOTS = ['src', 'astro', 'scripts', 'lib', 'e2e', 'public']

const read = (root: string, path: string): string => readFileSync(join(root, path), 'utf-8')

/** The live docs `options` names that exist, in a stable order. */
export function liveDocs(root: string, options: Pick<DocDriftOptions, 'docs'> = {}): string[] {
  const dirs = workspaces(root).map(w => w.dir)
  const docs = [
    'AGENTS.md',
    'CLAUDE.md',
    'README.md',
    ...(options.docs?.files ?? []),
    ...dirs.flatMap(dir => [`${dir}/AGENTS.md`, `${dir}/CLAUDE.md`]),
    ...['.claude/rules', ...(options.docs?.dirs ?? [])].flatMap(dir => markdownIn(root, dir))
  ]
  return [...new Set(docs)].filter(doc => existsSync(join(root, doc)))
}

/** The hook scripts in `dir`, sorted. */
function hookScripts(root: string, dir: string): string[] {
  const full = join(root, dir)
  if (!existsSync(full)) return []
  return readdirSync(full)
    .filter(name => name.endsWith('.sh'))
    .sort()
    .map(name => `${dir}/${name}`)
}

/** A hook script read as prose: comment markers dropped, so its comments split into sentences. */
const hookProse = (source: string): string => source.replace(/^[ \t]*#+[ \t]?/gm, '')

// ─── paths ──────────────────────────────────────────────────────────────────

const CITATION_PROPOSAL =
  /\b(planned|proposed|propose|proposes|does not exist yet|doesn't exist yet|not yet exist)\b/
const CITATION_IMPERATIVE_CREATE = /^[\s>*_\-+|]*(?:\d+[.)]\s+)?create\b/
const CITATION_HISTORY =
  /\b(deleted|removed|retired|no longer|used to|formerly|never existed|does not exist|did not exist|never written|was renamed|superseded)\b/
const PLAN_DOC_STATUS = /^>?\s*\*\*Status:?\*\*:?\s*(?:plan|proposed|proposal|draft)\b/im
const BARE_CONFIG_FILE = /^[A-Za-z0-9_-]+\.(?:toml|yaml|yml)$/
const CONTEXT_WORDS = 6

/** The repo path a backticked token names, or null when it is not a path claim. */
export function pathCandidate(token: string, roots: PathRoots = {}): string | null {
  const repo = roots.repo ?? DEFAULT_REPO_ROOTS
  const workspace = roots.workspace ?? DEFAULT_WORKSPACE_ROOTS
  const imports = new Set(roots.imports ?? [])
  const candidate = token.replace(/(?::\d+)+$/, '').replace(/#[\w-]*$/, '')
  // Globs, placeholders, URLs, env expansions and home paths name a set or a template.
  if (/[*<>{}$~?\s]|:\/\//.test(candidate) || candidate.includes(':')) return null
  if (candidate.endsWith('.') || candidate.startsWith('/')) return null
  if (BARE_CONFIG_FILE.test(candidate)) return candidate
  if (!candidate.includes('/')) return null
  const first = candidate.split('/')[0] ?? ''
  if (imports.has(first) && !/\.\w+$/.test(candidate) && !candidate.endsWith('/')) return null
  return repo.includes(first) || workspace.includes(first) ? candidate : null
}

/** Docs cite modules the way code imports them, without an extension. */
const existsAsModule = (path: string): boolean =>
  ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].some(suffix => existsSync(`${path}${suffix}`))

function resolvesFrom(
  root: string,
  doc: string,
  candidate: string,
  dirs: readonly string[],
  roots: PathRoots
): boolean {
  if (existsAsModule(join(root, candidate))) return true
  if (existsAsModule(join(root, dirname(doc), candidate))) return true
  const first = candidate.split('/')[0] ?? ''
  if ((roots.workspace ?? DEFAULT_WORKSPACE_ROOTS).includes(first) || first === 'test') {
    return dirs.some(
      ws =>
        existsAsModule(join(root, ws, candidate)) ||
        existsAsModule(join(root, ws, 'src', candidate))
    )
  }
  if (BARE_CONFIG_FILE.test(candidate))
    return existsSync(join(root, '.github/workflows', candidate))
  return false
}

const proseOf = (text: string): string => text.replace(/`[^`]*`/g, ' code ').toLowerCase()

/**
 * Whether the citation at `index` is offered as history or a proposal: a marker within a few
 * words of it, inside its sentence, or a sentence opening with an imperative "Create".
 */
export function citationReadsAsHistoryOrProposal(
  text: string,
  index: number,
  length: number
): boolean {
  const [start, end] = sentenceBounds(text, index)
  if (CITATION_IMPERATIVE_CREATE.test(proseOf(text.slice(start, end)))) return true
  const before = proseOf(text.slice(start, index)).split(/\s+/).filter(Boolean)
  const after = proseOf(text.slice(index + length, end))
    .split(/\s+/)
    .filter(Boolean)
  const window = [...before.slice(-CONTEXT_WORDS), ...after.slice(0, CONTEXT_WORDS)].join(' ')
  return CITATION_HISTORY.test(window) || CITATION_PROPOSAL.test(window)
}

/** Every backticked repo path in the live docs and hooks exists. */
export function checkPaths(root: string, options: DocDriftOptions = { profiles: [] }): DocVerdict {
  const roots = options.paths || {}
  const failures: string[] = []
  const dirs = workspaces(root).map(w => w.dir)
  const isGitignored = gitignoredMatcher(root)
  let checked = 0
  const sources = [
    ...liveDocs(root, options).map(doc => [doc, read(root, doc)] as const),
    ...hookScripts(root, options.hooks ?? '.claude/hooks').map(
      hook => [hook, hookProse(read(root, hook))] as const
    )
  ]
  for (const [doc, source] of sources) {
    if (PLAN_DOC_STATUS.test(source.split('\n').slice(0, 20).join('\n'))) continue
    for (const block of splitMarkdownBlocks(source)) {
      for (const match of block.text.matchAll(/`([^`\n]+)`/g)) {
        const candidate = pathCandidate(match[1] as string, roots)
        if (candidate === null || isGitignored(candidate)) continue
        if (citationReadsAsHistoryOrProposal(block.text, match.index ?? 0, match[0].length))
          continue
        checked++
        if (resolvesFrom(root, doc, candidate, dirs, roots)) continue
        failures.push(
          `${doc}:${lineOf(block, match.index ?? 0)} cites \`${candidate}\`, which does not exist. ` +
            'Fix the path, or, if the citation is history, say so beside it ("`x.ts` (since deleted)").'
        )
      }
    }
  }
  return { ok: `cited repo paths resolve (${checked} checked)`, failures }
}

// ─── scripts ────────────────────────────────────────────────────────────────

interface ScriptContext {
  readonly rootScripts: ReadonlySet<string>
  /** Workspace name to its dir. */
  readonly byName: ReadonlyMap<string, string>
  readonly scriptsIn: (dir: string) => ReadonlySet<string>
  readonly dirs: readonly string[]
  readonly checkIds: readonly string[] | undefined
}

function scriptContext(root: string, options: Pick<DocDriftOptions, 'registry'>): ScriptContext {
  const all = workspaces(root)
  const scripts = new Map(all.map(w => [w.dir, new Set(Object.keys(w.manifest.scripts ?? {}))]))
  const rootManifest = join(root, 'package.json')
  const rootScripts = existsSync(rootManifest)
    ? new Set(
        Object.keys((JSON.parse(read(root, 'package.json')) as { scripts?: object }).scripts ?? {})
      )
    : new Set<string>()
  return {
    rootScripts,
    byName: new Map(all.map(w => [w.manifest.name ?? w.dir.split('/').pop() ?? w.dir, w.dir])),
    scriptsIn: dir => scripts.get(dir) ?? new Set(),
    dirs: all.map(w => w.dir),
    checkIds: options.registry?.().map(c => c.id)
  }
}

/** The workspace a doc sits in, whose scripts it may name without `--filter`. */
const owningWorkspace = (doc: string, dirs: readonly string[]): string | undefined =>
  dirs.filter(dir => doc.startsWith(`${dir}/`)).sort((a, b) => b.length - a.length)[0]

/** Failures for each bun command reference in `text`, and the number judged. */
function scriptReferenceFailures(
  label: string,
  text: string,
  ctx: ScriptContext,
  owner: string | undefined
): { failures: string[]; checked: number } {
  const failures: string[] = []
  const local = owner ? ctx.scriptsIn(owner) : new Set<string>()
  let checked = 0
  for (const m of text.matchAll(/\bbun run ([a-z][\w:-]*)/g)) {
    const script = m[1] as string
    checked++
    if (!ctx.rootScripts.has(script) && !local.has(script)) {
      failures.push(
        `${label} references \`bun run ${script}\`, which is not a script in the root ` +
          `package.json${owner ? ` or ${owner}/package.json` : ''}.`
      )
    }
  }
  // `bun run check a b`: the words after `check` are registry ids, but only where the command
  // visibly ends (a closing backtick or quote, or end of line or `#`).
  const ids = ctx.checkIds
  if (ids) {
    for (const m of text.matchAll(/\bbun run check((?: [a-z][a-z-]*)+)(?=[`'"]|[ \t]*(?:#|$))/gm)) {
      for (const id of (m[1] ?? '').trim().split(' ')) {
        checked++
        if (!ids.includes(id)) {
          failures.push(
            `${label} references \`bun run check ${id}\`, but \`${id}\` is not a check id in ` +
              `gates.config.ts (known: ${ids.join(', ')}).`
          )
        }
      }
    }
  }
  for (const m of text.matchAll(/\bbun --filter ([\w@/-]+) ([a-z][\w:-]*)/g)) {
    const workspace = m[1] as string
    const script = m[2] as string
    checked++
    const dir = ctx.byName.get(workspace)
    if (dir === undefined) {
      failures.push(`${label} references \`bun --filter ${workspace}\`, which is no workspace.`)
    } else if (!ctx.scriptsIn(dir).has(script)) {
      failures.push(
        `${label} references \`bun --filter ${workspace} ${script}\`, which is not a script in ${dir}/package.json.`
      )
    }
  }
  return { failures, checked }
}

/** Every bun command the live docs and hooks name is real. */
export function checkScripts(
  root: string,
  options: DocDriftOptions = { profiles: [] }
): DocVerdict {
  const ctx = scriptContext(root, options)
  const failures: string[] = []
  let checked = 0
  for (const doc of [
    ...liveDocs(root, options),
    ...hookScripts(root, options.hooks ?? '.claude/hooks')
  ]) {
    const found = scriptReferenceFailures(doc, read(root, doc), ctx, owningWorkspace(doc, ctx.dirs))
    failures.push(...found.failures)
    checked += found.checked
  }
  return { ok: `documented bun scripts exist (${checked} references checked)`, failures }
}

/** A path template, not a path: `docs/adr/NNN-slug.md`. */
const FIX_HINT_TEMPLATE = /\bN{3,}\b/

/** The fix hints print under a red gate: every repo path one names exists, every bun command is real. */
export function checkFixHints(
  root: string,
  options: DocDriftOptions = { profiles: [] }
): DocVerdict {
  const hints = options.registry?.() ?? []
  const roots = options.paths || {}
  const repo = roots.repo ?? DEFAULT_REPO_ROOTS
  const pathRe = new RegExp(
    `(?<![\\w./-])((?:${repo.map(r => r.replace('.', '\\.')).join('|')})/[\\w./-]*[\\w/])`,
    'g'
  )
  const ctx = scriptContext(root, options)
  const failures: string[] = []
  let checked = 0
  for (const { id, fix } of hints) {
    const label = `gates.config.ts fix hint for \`${id}\``
    for (const m of fix.matchAll(pathRe)) {
      const candidate = (m[1] as string).replace(/\/$/, '')
      if (FIX_HINT_TEMPLATE.test(candidate)) continue
      checked++
      if (!resolvesFrom(root, 'gates.config.ts', candidate, ctx.dirs, roots)) {
        failures.push(`${label} names ${candidate}, which does not exist. Fix the hint.`)
      }
    }
    const found = scriptReferenceFailures(label, fix, ctx, undefined)
    failures.push(...found.failures)
    checked += found.checked
  }
  return { ok: `registry fix hints name real paths and scripts (${checked} checked)`, failures }
}

// ─── links ──────────────────────────────────────────────────────────────────

/** `text` percent-decoded, or as written when its escapes are malformed (`100%.md`). */
const decoded = (text: string): string => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

const LINK = /\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)|^\s*\[[^\]]+\]:\s*<?([^\s>]+)>?/gm

/** Every relative markdown link in `docs` (tracked `.md` files by default) resolves, with its anchor. */
export function checkLinks(
  root: string,
  docs: readonly string[] = listedPaths(root).filter(path => path.endsWith('.md'))
): DocVerdict {
  const failures: string[] = []
  const isGitignored = gitignoredMatcher(root)
  const cache = new Map<string, Set<string>>()
  const slugsOf = (file: string): Set<string> => {
    let slugs = cache.get(file)
    if (slugs === undefined) {
      slugs = headingSlugs(read(root, file))
      cache.set(file, slugs)
    }
    return slugs
  }
  let checked = 0
  for (const doc of docs) {
    for (const block of splitMarkdownBlocks(read(root, doc))) {
      // A link inside a code span is an example, not a link.
      const text = block.text.replace(/`[^`\n]*`/g, span => ' '.repeat(span.length))
      for (const m of text.matchAll(LINK)) {
        const target = (m[1] ?? m[2]) as string
        if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue
        const at = `${doc}:${lineOf(block, m.index ?? 0)}`
        const path = decoded(target.replace(/[#?].*$/, ''))
        const resolved =
          path === '' ? doc : path.startsWith('/') ? path.slice(1) : join(dirname(doc), path)
        if (isGitignored(resolved)) continue
        checked++
        if (!existsSync(join(root, resolved))) {
          failures.push(`${at} links to \`${target}\`, which does not exist.`)
          continue
        }
        const fragment = target.match(/#([^?]*)$/)?.[1]
        if (fragment === undefined || fragment === '' || !resolved.endsWith('.md')) continue
        if (!slugsOf(resolved).has(decoded(fragment))) {
          failures.push(
            `${at} links to \`${target}\`, whose #${fragment} is no heading or anchor in ${resolved}.`
          )
        }
      }
    }
  }
  return {
    ok: `relative markdown links and their anchors resolve (${checked} in ${docs.length} files)`,
    failures
  }
}

// ─── size ───────────────────────────────────────────────────────────────────

/** Every `CLAUDE.md` (with its imports) and rule within its character budget. */
export function checkDocSizes(root: string, sizes: DocSizes = {}): DocVerdict {
  const failures: string[] = []
  const overBudget = sizes.overBudget ?? {}
  const guides = [...workspaces(root).map(w => w.dir), ...(sizes.guides ?? [])].map(
    dir => `${dir}/CLAUDE.md`
  )
  const claudeMds = ['CLAUDE.md', ...guides].filter(doc => existsSync(join(root, doc)))
  const budgeted: [string, number][] = [
    ...claudeMds.map((doc): [string, number] => [doc, sizes.claudeMd ?? 8_000]),
    ...markdownIn(root, '.claude/rules').map((doc): [string, number] => [doc, sizes.rules ?? 4_000])
  ]
  for (const [doc, budget] of Object.entries(sizes.collapsed ?? {})) {
    if (existsSync(join(root, doc))) budgeted.push([doc, budget])
    else failures.push(`the size budgets name ${doc}, which does not exist. Remove the entry.`)
  }
  for (const [doc, base] of budgeted) {
    const budget = overBudget[doc] ?? base
    const text = read(root, doc)
    const imported = importsOf(doc, text)
    let size = [...text].length
    for (const path of imported) {
      if (existsSync(join(root, path))) size += [...read(root, path)].length
      else failures.push(`${doc} imports @${path}, which does not exist.`)
    }
    if (size > budget) {
      const what = imported.length > 0 ? `${doc} with ${imported.join(', ')}` : doc
      failures.push(
        `${what} is ${size} characters, over its ${budget}-character budget. Cut it: no rosters, ` +
          'no history, no restating what a check or --list already says.'
      )
    }
  }
  for (const doc of Object.keys(overBudget)) {
    if (!budgeted.some(([d]) => d === doc)) {
      failures.push(`overBudget names ${doc}, which is not a budgeted file. Remove the entry.`)
    }
  }
  return { ok: `${budgeted.length} agent docs within their size budgets`, failures }
}

// ─── the gate ───────────────────────────────────────────────────────────────

/** The checks `options` turns on, in order, each with the fix its failures print. */
export function docDriftChecks(options: DocDriftOptions): DocCheck[] {
  const { size } = options
  return [
    ...(options.paths === false
      ? []
      : [
          {
            id: 'paths',
            fix: 'fix the path, or mark a deliberately historical one beside it ("`x.ts` (since deleted)")',
            run: (root: string) => checkPaths(root, options)
          }
        ]),
    ...(options.scripts === false
      ? []
      : [
          {
            id: 'scripts',
            fix: 'fix the command, or add the script to the package.json it names',
            run: (root: string) => checkScripts(root, options)
          }
        ]),
    ...(options.registry
      ? [
          {
            id: 'fixes',
            fix: 'fix the path or command in that gates.config.ts fix hint',
            run: (root: string) => checkFixHints(root, options)
          }
        ]
      : []),
    ...(options.links === false
      ? []
      : [
          {
            id: 'links',
            fix: 'fix the link or its #fragment',
            run: (root: string) => checkLinks(root)
          }
        ]),
    ...(size
      ? [
          {
            id: 'size',
            fix: 'cut the doc to its size budget: no rosters, no history',
            run: (root: string) => checkDocSizes(root, size)
          }
        ]
      : []),
    ...(options.extra ?? [])
  ]
}

/** Runs the doc-drift checks at `context.root`; each failing check prints its failures and fix. */
export function runDocDrift(context: CheckContext, options: DocDriftOptions): number {
  const docs = liveDocs(context.root, options)
  assertScanFloor('doc-drift (live-instruction docs)', docs.length, options.floor ?? 1)
  context.log(`  (${docs.length} live-instruction docs scanned)`)
  const failed: { check: DocCheck; failures: readonly string[] }[] = []
  for (const check of docDriftChecks(options)) {
    const result = check.run(context.root)
    if (result.failures.length === 0) context.log(`✓ ${result.ok}`)
    else failed.push({ check, failures: result.failures })
  }
  for (const { check, failures } of failed) {
    for (const message of failures) context.error(`✗ ${message}`)
    context.error(`  fix (${check.id}): ${check.fix}`)
  }
  const count = failed.reduce((n, f) => n + f.failures.length, 0)
  if (count > 0) context.error(`\n${count} doc-drift failure(s)`)
  return count > 0 ? 1 : 0
}

/**
 * Is what a doc tells a reader still true? Backticked repo paths exist, documented bun commands
 * and check ids are real, the gates' own fix hints name real paths and commands, relative markdown
 * links land on a file and a heading, and agent docs keep to their size budgets. A site adds its
 * own doc rules as `extra`.
 */
export function docDrift(options: DocDriftOptions): CheckSpec {
  const ids = docDriftChecks(options).map(c => c.id)
  return builtinCheck(
    {
      id: 'doc-drift',
      guards: `what the docs say is still true: ${ids.join(', ')}`,
      fix: 'each failure prints its own fix'
    },
    options,
    context => runDocDrift(context, options)
  )
}
