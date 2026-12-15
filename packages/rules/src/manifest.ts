/**
 * A private rules repo's `manifest.json` and its per-book contents pages, from the repo's own
 * `manifest.config.json`.
 *
 *   kithtown-rules manifest [repo=.]           write manifest.json and the contents pages
 *   kithtown-rules manifest [repo=.] --check   fail if either is stale, or a text layer is
 *                                              missing or lacks a page (CI runs this)
 *
 * The manifest lists every file an agent might want: what it is, whether it is the current
 * edition, its page count, its sha256, and where its text layers and contents page are. A
 * contents page (`<toc>/<name>.md`) is the PDF's own outline with page numbers. Pages are PDF
 * pages, the same `p.N` the extract's `<!-- page N -->` markers and `rules find` cite.
 *
 * A binary that is not on disk (kept in a bucket, say) keeps its committed entry and contents
 * page, so `--check` runs without the PDFs; its text layers are still checked. A PDF on disk
 * needs `pdfinfo`, and a contents page `pdftohtml` (poppler).
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { basename, dirname, join, posix } from 'node:path'

/** The file a rules repo describes its layout in. */
export const MANIFEST_CONFIG = 'manifest.config.json'

/** The file the tool writes. */
export const MANIFEST_FILE = 'manifest.json'

/** A folder of the repo's files, all of one kind. */
export interface ManifestArea {
  /** The folder, relative to the repo (`.` for its root). Not recursive. */
  readonly dir: string
  /** What its files are: "book", "errata", "map". A source's `kind` wins over it. */
  readonly kind: string
  /** `false`: an earlier edition, kept for diffing. Default `true`. */
  readonly current?: boolean
  /** Which files it holds, by extension. Default `pdf`, `jpg`, `jpeg`, `png`. */
  readonly extensions?: readonly string[]
  /** Where a PDF's text layer is: `<text>/<name>.txt`. */
  readonly text?: string
  /** Where a PDF's raw (content-stream) layer is: `<raw>/<name>.txt`. */
  readonly raw?: string
  /** Write a contents page from each PDF's outline. */
  readonly toc?: boolean
  /** The layers every PDF here must have; `--check` names a missing one. */
  readonly requires?: readonly ('text' | 'raw')[]
}

/** A rules repo's `manifest.config.json`. */
export interface ManifestConfig {
  /** The manifest's `about` line. */
  readonly about: string
  readonly areas: readonly ManifestArea[]
  /** Texts with no PDF behind them (a hand transcript, a web page's text), with a note each. */
  readonly transcripts?: Readonly<Record<string, string>>
  /** A pattern whose first group is a file's edition, matched on its name without extension. */
  readonly edition?: string
  /**
   * A JSON file (`{ files: [{ path, … }] }`) whose entries add fields to the manifest's entry
   * of the same path: a `url` it was fetched from, a `kind` or `edition` the name doesn't say.
   */
  readonly sources?: string
  /** Where contents pages go. Default `extracted/toc`. */
  readonly tocDir?: string
  /** What to run when a required layer is missing, shown with the problem. */
  readonly extractHint?: string
  /**
   * Binaries gone for good (from the repo and from wherever they were kept): their committed
   * entries are dropped instead of kept. A binary moved to another path drops on its own once
   * it is on disk there.
   */
  readonly removed?: readonly string[]
}

/** One file of the manifest. */
export interface ManifestEntry {
  readonly path: string
  readonly kind: string
  readonly current: boolean
  readonly edition?: string
  readonly note?: string
  readonly bytes: number
  readonly sha256: string
  readonly pages?: number
  readonly text?: string
  readonly raw?: string
  readonly toc?: string
  readonly [field: string]: unknown
}

/** A PDF outline item, nested as the PDF nests them. */
export interface OutlineItem {
  readonly title: string
  readonly page?: number | undefined
  readonly children: OutlineItem[]
}

/** How the tool reads a PDF; tests pass their own. */
export interface PdfReader {
  /** Its page count. */
  pages(path: string): number
  /** Its outline (bookmarks). */
  outline(path: string): OutlineItem[]
}

function run(cmd: string, args: readonly string[]): string {
  const result = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28 })
  if (result.error) {
    const missing = (result.error as NodeJS.ErrnoException).code === 'ENOENT'
    throw new Error(`${cmd} could not run${missing ? ' (install poppler)' : ''}: ${result.error}`)
  }
  if (result.status !== 0) throw new Error(`${cmd} ${args.join(' ')}: ${result.stderr}`)
  return result.stdout
}

/** poppler's `pdfinfo` and `pdftohtml`. */
export const POPPLER: PdfReader = {
  pages: path => {
    const pages = Number(run('pdfinfo', [path]).match(/^Pages:\s+(\d+)/m)?.[1])
    if (!Number.isInteger(pages) || pages < 1)
      throw new Error(`pdfinfo gave no page count for ${path}`)
    return pages
  },
  outline: path =>
    parseOutline(run('pdftohtml', ['-q', '-nodrm', '-xml', '-i', '-l', '1', '-stdout', path]))
}

const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'"
}

function decode(text: string): string {
  // Tags first: an escaped `&lt;Burn&gt;` is a title's text, not a tag.
  return (
    text
      .replace(/<[^>]+>/g, '')
      // One pass, so a decoded `&` never starts another entity.
      .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, name: string) => {
        if (!name.startsWith('#')) return ENTITIES[name] ?? whole
        const code = /^#x/i.test(name) ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1))
        return code <= 0x10ffff ? String.fromCodePoint(code) : whole
      })
      .replace(/\s+/g, ' ')
      .trim()
  )
}

/** The outline in `pdftohtml -xml`'s output. */
export function parseOutline(xml: string): OutlineItem[] {
  const root: OutlineItem[] = []
  const stack: OutlineItem[][] = []
  let level = root
  let last: OutlineItem | undefined
  for (const match of xml.matchAll(
    /<outline>|<\/outline>|<item(?: page="(\d+)")?>([\s\S]*?)<\/item>/g
  )) {
    if (match[0] === '<outline>') {
      if (stack.length > 0) level = last?.children ?? level
      stack.push(level)
    } else if (match[0] === '</outline>') {
      stack.pop()
      level = stack.at(-1) ?? root
    } else {
      last = {
        title: decode(match[2] ?? ''),
        page: match[1] ? Number(match[1]) : undefined,
        children: []
      }
      level.push(last)
    }
  }
  return root
}

/** A contents page: the outline as a nested list, each item with its `p.N`. */
export function tocMarkdown(name: string, items: readonly OutlineItem[]): string {
  const lines = [
    `# ${name}: contents`,
    '',
    "The PDF's own bookmarks. `p.N` is the PDF page: the extract's `<!-- page N -->` and `rules:find`'s citation.",
    ''
  ]
  const walk = (list: readonly OutlineItem[], depth: number): void => {
    for (const item of list) {
      if (item.title)
        lines.push(`${'  '.repeat(depth)}- ${item.title}${item.page ? ` p.${item.page}` : ''}`)
      walk(item.children, depth + 1)
    }
  }
  walk(items, 0)
  return `${lines.join('\n')}\n`
}

/** An outline that only numbers the pages, or leaves them untitled, says nothing. */
function informative(items: readonly OutlineItem[]): boolean {
  const titles: string[] = []
  const walk = (list: readonly OutlineItem[]): void => {
    for (const item of list) {
      titles.push(item.title)
      walk(item.children)
    }
  }
  walk(items)
  return titles.some(title => title && !/^(page \d+|untitled)$/i.test(title))
}

// A fixed locale, so every machine writes the same order.
const COLLATOR = new Intl.Collator('en', { numeric: true })
const byName = (a: string, b: string): number => COLLATOR.compare(a, b)

/** A folder as the manifest's paths name it: forward slashes, no `./`, no trailing `/`. */
const folder = (dir: string): string => posix.normalize(dir).replace(/(.)\/+$/, '$1')

/** The files directly in `dir` (relative to `root`) whose names match. */
function filesIn(root: string, dir: string, pattern: RegExp): string[] {
  const abs = join(root, dir)
  if (!existsSync(abs)) return []
  return readdirSync(abs)
    .filter(name => pattern.test(name) && statSync(join(abs, name)).isFile())
    .sort(byName)
}

/** Whether a contents page in the folder is one this tool wrote (it never touches other Markdown). */
const isContentsPage = (path: string): boolean =>
  /^# .*: contents\r?\n/.test(readFileSync(path, 'utf8'))

/** `dir/name` as the manifest writes paths: forward slashes, no `./`. */
const repoPath = (dir: string, name: string): string => posix.normalize(posix.join(dir, name))

function sha256(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

/** The repo's `manifest.config.json`. */
export function readManifestConfig(root: string): ManifestConfig {
  const path = join(root, MANIFEST_CONFIG)
  if (!existsSync(path)) throw new Error(`${root} has no ${MANIFEST_CONFIG}`)
  let config: Partial<ManifestConfig>
  try {
    config = (JSON.parse(readFileSync(path, 'utf8')) ?? {}) as Partial<ManifestConfig>
  } catch (caught) {
    throw new Error(`${path} is not JSON: ${caught instanceof Error ? caught.message : caught}`)
  }
  const areasOk =
    Array.isArray(config.areas) &&
    config.areas.every(area => typeof area?.dir === 'string' && typeof area?.kind === 'string')
  if (typeof config.about !== 'string' || !areasOk)
    throw new Error(`${path} needs an "about" string and "areas", each with a "dir" and a "kind"`)
  const dirs = (config.areas ?? []).map(area => folder(area.dir))
  const shared = dirs.find((dir, at) => dirs.indexOf(dir) !== at)
  if (shared !== undefined) throw new Error(`${path}: two areas share the folder ${shared}`)
  for (const area of config.areas ?? [])
    if (
      (area.requires !== undefined &&
        (!Array.isArray(area.requires) ||
          area.requires.some(layer => layer !== 'text' && layer !== 'raw'))) ||
      (area.extensions !== undefined &&
        (!Array.isArray(area.extensions) || area.extensions.some(ext => typeof ext !== 'string')))
    )
      throw new Error(
        `${path}: area ${area.dir}'s "requires" lists text or raw, and "extensions" lists strings`
      )
  return config as ManifestConfig
}

/** The committed manifest's entries, by path. */
function committed(root: string): Map<string, ManifestEntry> {
  const path = join(root, MANIFEST_FILE)
  if (!existsSync(path)) return new Map()
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(path, 'utf8'))
  } catch (caught) {
    throw new Error(
      `${MANIFEST_FILE} is not JSON (a merge conflict?): fix it by hand first, or its kept entries are lost. ${caught instanceof Error ? caught.message : ''}`
    )
  }
  const files = (parsed as { files?: unknown } | null)?.files
  return new Map(
    (Array.isArray(files) ? (files as ManifestEntry[]) : [])
      .filter(entry => typeof entry?.path === 'string')
      .map(entry => [entry.path, entry])
  )
}

/** The sources file's extra fields, by path. */
function sourcesOf(root: string, config: ManifestConfig): Map<string, Record<string, unknown>> {
  if (!config.sources) return new Map()
  const path = join(root, config.sources)
  let files: unknown
  try {
    files = (JSON.parse(readFileSync(path, 'utf8')) as { files?: unknown }).files
  } catch (caught) {
    throw new Error(
      `${path} (the config's sources) could not be read: ${caught instanceof Error ? caught.message : caught}`
    )
  }
  if (!Array.isArray(files)) throw new Error(`${path} (the config's sources) has no "files" list`)
  return new Map(
    (files as { path?: unknown; [field: string]: unknown }[])
      .filter(file => typeof file?.path === 'string')
      .map(({ path: at, ...fields }) => [posix.normalize(at as string), fields])
  )
}

const extensionPattern = (area: ManifestArea): RegExp =>
  new RegExp(
    `\\.(${(area.extensions ?? ['pdf', 'jpg', 'jpeg', 'png']).map(ext => ext.replace(/[^\w]/g, '')).join('|')})$`,
    'i'
  )

/** The manifest and contents pages as they should be. */
export interface BuiltManifest {
  readonly entries: ManifestEntry[]
  /** Each contents page's text, by path. */
  readonly tocs: Map<string, string>
  /** Committed entries dropped because their binary is now on disk at another path. */
  readonly moved: string[]
}

/** The fields a sources file may add: what it says about a file, never what the tool measures. */
const MEASURED = new Set(['path', 'current', 'bytes', 'sha256', 'pages', 'text', 'raw', 'toc'])
const described = (fields: Record<string, unknown> | undefined): Record<string, unknown> =>
  Object.fromEntries(Object.entries(fields ?? {}).filter(([name]) => !MEASURED.has(name)))

/** Builds the manifest from what is on disk, keeping the committed entry of a binary that isn't. */
export function buildManifest(
  root: string,
  config: ManifestConfig = readManifestConfig(root),
  pdf: PdfReader = POPPLER
): BuiltManifest {
  const entries: ManifestEntry[] = []
  const tocs = new Map<string, string>()
  const before = committed(root)
  const sources = sourcesOf(root, config)
  const tocDir = config.tocDir ?? 'extracted/toc'
  const editionPattern = config.edition ? new RegExp(config.edition) : undefined
  // Every binary on disk, by content: a committed entry whose binary sits at another path moved.
  const hashes = new Map<string, string>()
  for (const area of config.areas)
    for (const file of filesIn(root, area.dir, extensionPattern(area)))
      hashes.set(repoPath(area.dir, file), sha256(join(root, area.dir, file)))
  // A file on disk at a path the manifest didn't list is where a listed binary may have moved.
  const onDisk = new Set([...hashes].filter(([path]) => !before.has(path)).map(([, hash]) => hash))
  const removed = new Set((config.removed ?? []).map(path => posix.normalize(path)))
  const moved: string[] = []
  for (const area of config.areas) {
    const pattern = extensionPattern(area)
    const dir = folder(area.dir)
    const names = new Set(filesIn(root, dir, pattern))
    // A binary kept elsewhere (a bucket) is still listed: its committed entry stands for it.
    for (const entry of before.values())
      if (dirname(entry.path) === dir && pattern.test(entry.path)) names.add(basename(entry.path))
    for (const file of [...names].sort(byName)) {
      const path = repoPath(dir, file)
      const abs = join(root, path)
      const name = file.replace(/\.[^.]+$/, '')
      const isPdf = /\.pdf$/i.test(file)
      const edition = editionPattern?.exec(name)?.[1]
      const kept = existsSync(abs) ? undefined : before.get(path)
      if (!existsSync(abs) && (!kept || removed.has(path))) continue
      if (kept && onDisk.has(kept.sha256)) {
        moved.push(path)
        continue
      }
      const entry: Record<string, unknown> = {
        path,
        kind: area.kind,
        current: area.current ?? true,
        ...(edition ? { edition } : {}),
        bytes: kept ? kept.bytes : statSync(abs).size,
        sha256: kept ? kept.sha256 : (hashes.get(path) ?? sha256(abs))
      }
      if (isPdf) {
        const pages = kept ? kept.pages : pdf.pages(abs)
        if (pages !== undefined) entry.pages = pages
        const text = area.text && repoPath(area.text, `${name}.txt`)
        // A required layer is always named, so the extractor writes it and --check misses it.
        const requires = area.requires ?? []
        if (text && (requires.includes('text') || existsSync(join(root, text)))) entry.text = text
        const raw = area.raw && repoPath(area.raw, `${name}.txt`)
        if (raw && (requires.includes('raw') || existsSync(join(root, raw)))) entry.raw = raw
        if (kept) {
          // Only the repo still holds a kept book's contents page; one that is gone stays gone.
          if (area.toc && kept.toc && existsSync(join(root, kept.toc))) {
            entry.toc = kept.toc
            tocs.set(kept.toc, readFileSync(join(root, kept.toc), 'utf8'))
          }
        } else if (area.toc) {
          const items = pdf.outline(abs)
          if (informative(items)) {
            const toc = repoPath(tocDir, `${name}.md`)
            entry.toc = toc
            tocs.set(toc, tocMarkdown(name, items))
          }
        }
      }
      entries.push({ ...entry, ...described(sources.get(path)) } as ManifestEntry)
    }
  }
  for (const [written, note] of Object.entries(config.transcripts ?? {})) {
    const path = posix.normalize(written)
    const abs = join(root, path)
    if (!existsSync(abs)) continue
    entries.push({
      path,
      kind: 'transcript',
      current: true,
      note,
      bytes: statSync(abs).size,
      sha256: sha256(abs),
      text: path,
      ...described(sources.get(path))
    })
  }
  return { entries, tocs, moved }
}

/** `manifest.json`'s text. */
export function renderManifest(config: ManifestConfig, entries: readonly ManifestEntry[]): string {
  return `${JSON.stringify({ about: config.about, files: entries }, null, 2)}\n`
}

function markers(path: string): number[] {
  return [...readFileSync(path, 'utf8').matchAll(/<!-- page (\d+) -->/g)].map(match =>
    Number(match[1])
  )
}

/** Every problem with what is committed, a line each. */
export function manifestProblems(
  root: string,
  config: ManifestConfig,
  built: BuiltManifest
): string[] {
  const out: string[] = []
  const { entries, tocs } = built
  const manifestPath = join(root, MANIFEST_FILE)
  const written = existsSync(manifestPath) ? readFileSync(manifestPath, 'utf8') : ''
  if (written !== renderManifest(config, entries)) out.push(`${MANIFEST_FILE} is stale`)
  const tocDir = config.tocDir ?? 'extracted/toc'
  for (const [path, page] of tocs) {
    const abs = join(root, path)
    if (!existsSync(abs) || readFileSync(abs, 'utf8') !== page) out.push(`${path} is stale`)
  }
  for (const file of filesIn(root, tocDir, /\.md$/))
    if (!tocs.has(repoPath(tocDir, file)) && isContentsPage(join(root, tocDir, file)))
      out.push(`${repoPath(tocDir, file)} has no book behind it`)
  // Two books of one name in different areas would share a contents page or a layer.
  const claimed = new Map<string, string>()
  for (const entry of entries)
    for (const path of [entry.toc, entry.text, entry.raw]) {
      if (!path) continue
      const first = claimed.get(path)
      if (first) out.push(`${entry.path} and ${first} both use ${path}: rename one`)
      else claimed.set(path, entry.path)
    }
  for (const path of Object.keys(config.transcripts ?? {}).map(written => posix.normalize(written)))
    if (!existsSync(join(root, path)))
      out.push(`${path} is missing (a transcript in ${MANIFEST_CONFIG})`)

  const areaOf = new Map<string, ManifestArea>()
  for (const area of config.areas) areaOf.set(folder(area.dir), area)
  const hint = config.extractHint ? ` (${config.extractHint})` : ''
  const texts = new Set<string>()
  for (const entry of entries) {
    const area = entry.kind === 'transcript' ? undefined : areaOf.get(dirname(entry.path))
    for (const layer of area?.requires ?? [])
      if (/\.pdf$/i.test(entry.path) && !entry[layer])
        out.push(`${entry.path} has no ${layer} layer${hint}`)
    for (const layer of [entry.text, entry.raw]) {
      if (!layer) continue
      texts.add(layer)
      if (entry.kind === 'transcript' || !entry.pages) continue
      const abs = join(root, layer)
      if (!existsSync(abs)) {
        out.push(`${layer} is missing${hint}`)
        continue
      }
      const got = markers(abs)
      const pages = entry.pages
      const wrong = Array.from({ length: Math.max(got.length, pages) }, (_, i) => i).find(
        i => i >= pages || got[i] !== i + 1
      )
      if (wrong !== undefined)
        out.push(
          got.length === 0
            ? `${layer} has no page markers; its PDF has ${entry.pages} pages`
            : wrong >= entry.pages
              ? `${layer} has ${got.length} page markers; its PDF has ${entry.pages} pages`
              : `${layer}'s page marker ${wrong + 1} is ${got[wrong] === undefined ? 'missing' : `page ${got[wrong]}`}; its PDF has ${entry.pages} pages`
        )
    }
  }
  const layerDirs = new Set(
    config.areas.flatMap(area => [area.text, area.raw]).flatMap(dir => (dir ? [folder(dir)] : []))
  )
  for (const dir of layerDirs)
    for (const file of filesIn(root, dir, /\.txt$/))
      if (!texts.has(repoPath(dir, file)))
        out.push(
          `${repoPath(dir, file)} has no PDF behind it (a transcript goes in ${MANIFEST_CONFIG}'s transcripts)`
        )
  return out
}

/** Writes the manifest and contents pages, and removes contents pages no book has. */
export function writeManifest(root: string, config: ManifestConfig, built: BuiltManifest): void {
  writeFileSync(join(root, MANIFEST_FILE), renderManifest(config, built.entries))
  const tocDir = config.tocDir ?? 'extracted/toc'
  if (built.tocs.size > 0) mkdirSync(join(root, tocDir), { recursive: true })
  for (const [path, page] of built.tocs) writeFileSync(join(root, path), page)
  for (const file of filesIn(root, tocDir, /\.md$/))
    if (!built.tocs.has(repoPath(tocDir, file)) && isContentsPage(join(root, tocDir, file)))
      unlinkSync(join(root, tocDir, file))
}
