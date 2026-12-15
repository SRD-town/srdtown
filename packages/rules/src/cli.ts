/**
 * `kithtown-rules find <term> [--dir=<extracted> | --rules-repo=<name>] [--raw] [--limit=N]`:
 * one line per passage, `Book p.N: …snippet…`, across every text in the extract.
 * `kithtown-rules extract [rulesDir=rules] [--manifest]`: writes the extract from the PDFs (needs
 * poppler); with `--manifest`, where the repo's `manifest.json` says.
 * `kithtown-rules manifest [repo=.] [--check]`: writes a rules repo's `manifest.json` and contents
 * pages from its `manifest.config.json`; `--check` fails when they are stale (`./manifest`).
 *
 * A site that labels its books or narrows the search wraps `runFind` with its own `texts`.
 */
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { extractRules, findExtractDir, LAYER_DIR, listFiles } from './extract'
import { findHits, formatHit, type SearchText } from './find'
import { joinWraps } from './fold'
import { buildManifest, manifestProblems, readManifestConfig, writeManifest } from './manifest'

const USAGE =
  'Usage: kithtown-rules find <term> [--dir=<extract dir> | --rules-repo=<sibling repo>] [--raw] [--limit=N]\n' +
  '       kithtown-rules extract [rules dir] [--manifest]\n' +
  '       kithtown-rules manifest [rules repo] [--check]'

/** What `runFind` reads and prints through. */
export interface FindOptions {
  /** The extract directory; found with `findExtractDir` from the working directory when absent. */
  readonly dir?: string
  /** The private rules repo's directory name, looked for beside the working directory. */
  readonly rulesRepo?: string
  /** Read for `RULES_EXTRACT_DIR`; defaults to `process.env`. */
  readonly env?: Readonly<Record<string, string | undefined>>
  /** The texts to search; every `.txt` in the layer at any depth, labelled by path, when absent. */
  readonly texts?: (dir: string) => readonly SearchText[]
  readonly log?: (line: string) => void
  readonly error?: (line: string) => void
}

/** Every `.txt` under `dir`, at any depth, labelled by its path; the flow layer skips `raw/`. */
function textsIn(dir: string, raw: boolean): SearchText[] {
  return listFiles(dir, name => name.endsWith('.txt'), raw ? [] : [LAYER_DIR.raw]).map(file => ({
    label: file.replace(/\.txt$/, ''),
    text: readFileSync(join(dir, file), 'utf8')
  }))
}

/** The `find` command; returns the exit code. */
export function runFind(args: readonly string[], options: FindOptions = {}): number {
  // biome-ignore lint/suspicious/noConsole: a CLI prints its results
  const log = options.log ?? console.log
  const error = options.error ?? console.error
  const flags = args.filter(arg => arg.startsWith('--'))
  const term = args.filter(arg => !arg.startsWith('--')).join(' ')
  const flagValue = (name: string): string | undefined =>
    flags.find(flag => flag.startsWith(`--${name}=`))?.slice(name.length + 3)
  const limitFlag = flagValue('limit')
  const limit = limitFlag === undefined ? 40 : /^\d+$/.test(limitFlag) ? Number(limitFlag) : -1
  const dirFlag = flagValue('dir')
  const rulesRepo = flagValue('rules-repo') ?? options.rulesRepo
  const unknown = flags.filter(flag => flag !== '--raw' && !/^--(limit|dir|rules-repo)=/.test(flag))
  if (
    !joinWraps(term) ||
    unknown.length > 0 ||
    [dirFlag, rulesRepo, limitFlag].includes('') ||
    !Number.isInteger(limit) ||
    limit < 0
  ) {
    error(USAGE)
    return 2
  }
  const root =
    dirFlag ??
    options.dir ??
    findExtractDir({
      repoRoot: process.cwd(),
      ...(rulesRepo ? { rulesRepo } : {}),
      // A sibling named on the command line wins over RULES_EXTRACT_DIR.
      ...(flagValue('rules-repo') ? { env: {} } : options.env ? { env: options.env } : {})
    })
  if (!root) {
    error(
      'No rules extract found. Pass --dir=<extract dir> or --rules-repo=<sibling repo>, or set RULES_EXTRACT_DIR.'
    )
    return 1
  }
  const dir = flags.includes('--raw') ? join(root, LAYER_DIR.raw) : root
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
    error(`No rules extract at ${dir}.`)
    return 1
  }
  const texts = options.texts ? options.texts(dir) : textsIn(dir, flags.includes('--raw'))
  const hits = findHits(texts, term).map(formatHit)
  const shown = limit === 0 ? hits : hits.slice(0, limit)
  for (const line of shown) log(line)
  const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`
  log(
    `\n${plural(hits.length, 'passage')} with "${term}" in ${plural(texts.length, 'text')} (${dir}).` +
      (shown.length < hits.length ? ` Showing ${shown.length}: --limit=0 prints all.` : '')
  )
  return 0
}

/** The whole CLI; returns the exit code. */
export function main(argv: readonly string[]): number {
  const [command, ...rest] = argv
  if (command === 'find') return runFind(rest)
  if (command === 'extract') {
    try {
      const flags = rest.filter(arg => arg.startsWith('-'))
      const dirs = rest.filter(arg => !arg.startsWith('-'))
      if (flags.some(flag => flag !== '--manifest') || dirs.length > 1) {
        console.error(USAGE)
        return 2
      }
      const manifest = flags.includes('--manifest')
      const dir = dirs[0] ?? 'rules'
      // biome-ignore lint/suspicious/noConsole: a CLI prints its progress
      extractRules(dir, console.log, { manifest })
      return 0
    } catch (caught) {
      console.error(caught instanceof Error ? caught.message : String(caught))
      return 1
    }
  }
  if (command === 'manifest') return runManifest(rest)
  console.error(USAGE)
  return 2
}

/** The `manifest` command; returns the exit code. */
export function runManifest(
  args: readonly string[],
  // biome-ignore lint/suspicious/noConsole: a CLI prints its progress
  log: (line: string) => void = console.log,
  error: (line: string) => void = console.error
): number {
  const flags = args.filter(arg => arg.startsWith('-'))
  const dirs = args.filter(arg => !arg.startsWith('-'))
  if (flags.some(flag => flag !== '--check') || dirs.length > 1) {
    error(USAGE)
    return 2
  }
  const root = dirs[0] ?? '.'
  try {
    const config = readManifestConfig(root)
    const built = buildManifest(root, config)
    if (flags.includes('--check')) {
      const found = manifestProblems(root, config, built)
      for (const problem of found) error(`✗ ${problem}`)
      if (found.length > 0) {
        error('\nFix: `kithtown-rules manifest` rewrites the manifest and contents pages.')
        return 1
      }
      log(`✓ ${built.entries.length} files, ${built.tocs.size} contents pages`)
      return 0
    }
    // Two books on one contents page or layer: writing would keep only one.
    const clashes = manifestProblems(root, config, built).filter(problem =>
      problem.endsWith(': rename one')
    )
    if (clashes.length > 0) {
      for (const problem of clashes) error(`✗ ${problem}`)
      return 1
    }
    for (const path of built.moved) log(`${path} moved: its old entry is gone`)
    writeManifest(root, config, built)
    log(`Wrote manifest.json (${built.entries.length} files) and ${built.tocs.size} contents pages`)
    return 0
  } catch (caught) {
    error(caught instanceof Error ? caught.message : String(caught))
    return 1
  }
}
