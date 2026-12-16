/**
 * A game whose SRD is open web pages rather than private PDFs: fetch each page once into a
 * cache, turn its text into Markdown, and write the page-marked extract `find` searches.
 *
 * A web SRD's "page" is one of its web pages, counted from 1 in the order the site lists them,
 * so `Source.page` and `Book p.N` mean the same thing for both kinds of source.
 *
 * Needs the optional peers `turndown`, `turndown-plugin-gfm` and `node-html-parser`: only this
 * subpath imports them.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { HTMLElement, parse } from 'node-html-parser'
import TurndownService from 'turndown'
import { tables } from 'turndown-plugin-gfm'

/** One page of a web SRD: its slug (the site's own name for it) and where it is served. */
export interface WebPage {
  readonly slug: string
  readonly url: string
}

/** The part of a DOM node a Markdown rule reads. */
export interface WebNode {
  readonly nodeName: string
  readonly classList: { contains(name: string): boolean }
  getAttribute(name: string): string | null
}

/** A site's own Markdown rule, which wins over the kit's for a node both take. */
export interface WebRule {
  readonly filter: (node: WebNode) => boolean
  readonly replacement: (content: string, node: WebNode) => string
}

/** How `importWebSrd` reads a web SRD. */
export interface WebSrdOptions {
  /** Every page, in the SRD's own order: a page's place in it is its page number. */
  readonly pages: readonly WebPage[]
  /**
   * Where fetched HTML is kept, one `<slug>.html` each; gitignore it. A page in it is never
   * fetched again: delete its file when the page moves or changes.
   */
  readonly cache: string
  /** Read only the cache, never the network; a page missing from it is an error. */
  readonly cached?: boolean
  /** CSS selectors for a page's title and its text. */
  readonly select: { readonly title: string; readonly body: string }
  /** The site's own route for an SRD page, which a link between pages is pointed at. */
  readonly route: (slug: string) => string
  /**
   * Other paths a page answers to, which links may use (a CMS's `node/10`): read from the
   * page's whole document.
   */
  readonly aliases?: (page: HTMLElement) => readonly string[]
  /** Rewrites a page's text before conversion (what Markdown cannot hold as it is). */
  readonly tidy?: (body: HTMLElement) => void
  /** The site's own Markdown rules, by name. */
  readonly rules?: Readonly<Record<string, WebRule>>
  /** Fetches a page; the global `fetch` when absent. */
  readonly fetch?: (
    url: string
  ) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>
}

/** One imported page. */
export interface WebSrdPage {
  readonly slug: string
  readonly url: string
  /** Counted from 1, in `pages` order. */
  readonly page: number
  readonly title: string
  readonly markdown: string
  /** The page's words without markup, after `tidy`: what `find` searches. */
  readonly text: string
}

/**
 * A link's path (with its query) on the SRD's own host, without slashes at either end, and its
 * `#hash`, read against the page it is on.
 */
function ownPath(href: string, base: URL): { path: string; hash: string } | undefined {
  if (href === '' || href.startsWith('#')) return undefined
  let url: URL
  try {
    url = new URL(href, base)
  } catch {
    return undefined
  }
  const bare = (host: string): string => host.replace(/^www\./, '')
  if (bare(url.hostname) !== bare(base.hostname)) return undefined
  return { path: url.pathname.replace(/^\/+|\/+$/g, '') + url.search, hash: url.hash }
}

/** A table's own rows, not those of a table nested in one of its cells. */
function ownRows(table: HTMLElement): HTMLElement[] {
  return table.querySelectorAll('tr').filter(row => row.closest('table') === table)
}

/**
 * Pads out each table's spans, which a Markdown table cannot hold: a cell spanning columns or
 * rows is followed by empty cells wherever it reached, so every later cell keeps its column.
 */
export function unspanTables(body: HTMLElement): void {
  // innermost first: rewriting a row rebuilds the tables nested in its cells
  for (const table of body.querySelectorAll('table').reverse()) {
    // Columns a rowspan above still covers: row index to column indexes.
    const owed = new Map<number, Set<number>>()
    for (const [r, row] of ownRows(table).entries()) {
      const cells = row.childNodes.filter(
        (node): node is HTMLElement => node instanceof HTMLElement && /^(TD|TH)$/.test(node.tagName)
      )
      const covered = owed.get(r) ?? new Set<number>()
      if (
        covered.size === 0 &&
        cells.every(c => !c.hasAttribute('colspan') && !c.hasAttribute('rowspan'))
      )
        continue
      const out: string[] = []
      const empty = (tag: string): void => {
        out.push(`<${tag}></${tag}>`)
      }
      let column = 0
      let tag = 'td'
      for (const cell of cells) {
        while (covered.has(column)) {
          empty(tag)
          column++
        }
        tag = cell.tagName.toLowerCase()
        const across = Math.max(1, Math.trunc(Number(cell.getAttribute('colspan'))) || 1)
        const down = Math.max(1, Math.trunc(Number(cell.getAttribute('rowspan'))) || 1)
        cell.removeAttribute('colspan')
        cell.removeAttribute('rowspan')
        out.push(cell.outerHTML)
        for (let i = 1; i < across; i++) empty(tag)
        for (let below = 1; below < down; below++) {
          const set = owed.get(r + below) ?? new Set<number>()
          for (let i = 0; i < across; i++) set.add(column + i)
          owed.set(r + below, set)
        }
        column += across
      }
      const last = Math.max(-1, ...covered)
      for (; column <= last; column++) empty(tag)
      row.set_content(out.join(''))
    }
  }
}

/**
 * Gives each table the heading row a Markdown table needs, else it passes through as raw HTML:
 * a first row of plain cells becomes the heading row, a caption becomes a paragraph after the
 * table, and column groups are dropped.
 */
export function headTables(body: HTMLElement): void {
  for (const table of body.querySelectorAll('table')) {
    const own = (found: HTMLElement[]): HTMLElement[] =>
      found.filter(node => node.closest('table') === table)
    const first = ownRows(table)[0]
    // A table with no rows has nothing to say, and the table rules cannot read it.
    if (!first) {
      table.remove()
      continue
    }
    for (const group of own(table.querySelectorAll('colgroup, col'))) group.remove()
    for (const caption of own(table.querySelectorAll('caption'))) {
      table.insertAdjacentHTML('afterend', `<p>${caption.innerHTML}</p>`)
      caption.remove()
    }
    if (first.parentNode?.tagName !== 'THEAD')
      for (const cell of first.childNodes)
        if (cell instanceof HTMLElement && cell.tagName === 'TD') cell.tagName = 'th'
  }
}

/** A cached page, or undefined when there is none yet (read once: no check-then-read race). */
function readCached(file: string): string | undefined {
  try {
    return readFileSync(file, 'utf8')
  } catch (caught) {
    if ((caught as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw caught
  }
}

/**
 * Escapes every `|` in a table cell's Markdown, which would end the cell. A backslash before one
 * is the text's own: Turndown has escaped it (`\\`), and code keeps it as it is.
 */
export function escapePipes(text: string): string {
  return text.split('|').join('\\|')
}

/**
 * Every page of a web SRD as Markdown. Art (`img`, `figure`) is left out: an SRD licence
 * covers its text. A link to another SRD page points at the site's own `route`, any other link
 * written in full (`https://…`, `//…`) is kept, and a bare path to a page the import does not
 * take keeps only its words.
 */
export async function importWebSrd(options: WebSrdOptions): Promise<WebSrdPage[]> {
  const first = options.pages[0]
  if (!first) return []
  for (const { slug } of options.pages)
    if (!/^[\w.-]+$/.test(slug) || slug.startsWith('.'))
      throw new Error(`${slug}: a page slug names its cache file, so it is one plain name`)
  const seen = new Set<string>()
  for (const { slug } of options.pages) {
    // Case folded: macOS keeps `Basics.html` and `basics.html` as one file.
    if (seen.has(slug.toLowerCase())) throw new Error(`${slug}: two pages share this slug`)
    seen.add(slug.toLowerCase())
  }
  const origin = new URL(first.url)
  const fetchPage = options.fetch ?? fetch
  const html = async ({ slug, url }: WebPage): Promise<string> => {
    const file = join(options.cache, `${slug}.html`)
    const kept = readCached(file)
    if (kept !== undefined) return kept
    if (options.cached)
      throw new Error(`${slug}: not in ${options.cache} (fetch it without --cached)`)
    const response = await fetchPage(url)
    if (!response.ok) throw new Error(`${url} answered ${response.status}`)
    const text = await response.text()
    mkdirSync(options.cache, { recursive: true })
    writeFileSync(file, text)
    return text
  }

  const documents = new Map<string, HTMLElement>()
  const slugs = new Map<string, string>()
  for (const page of options.pages) {
    const document = parse(await html(page))
    documents.set(page.slug, document)
    slugs.set(ownPath(page.url, origin)?.path ?? page.slug, page.slug)
    for (const alias of options.aliases?.(document) ?? []) slugs.set(alias, page.slug)
  }

  const turndown = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    emDelimiter: '_'
  })
  turndown.use(tables)
  // The page being converted, which a relative link is read against.
  const current = { url: origin }
  // Turndown tries the rule added last first: the kit's go in before the site's, so a site's
  // own rule for a link or a picture wins.
  // A cell's pipes and line breaks would end it or its row early.
  turndown.addRule('kithtown-table-cell', {
    filter: ['th', 'td'],
    replacement: (content, node) => {
      const parent = node.parentNode
      const first = parent ? Array.prototype.indexOf.call(parent.childNodes, node) === 0 : true
      const text = escapePipes(content.trim().replace(/\s*\n+\s*/g, ' '))
      return `${first ? '| ' : ' '}${text} |`
    }
  })
  turndown.addRule('kithtown-no-art', { filter: ['img', 'figure'], replacement: () => '' })
  turndown.addRule('kithtown-links', {
    filter: 'a',
    replacement: (content, node) => {
      const href = (node as unknown as WebNode).getAttribute('href') ?? ''
      const own = ownPath(href, current.url)
      const slug = own && slugs.get(own.path)
      if (slug) return `[${content}](${options.route(slug)}${own.hash})`
      // A link written in full (on the SRD's host or off it) stays; a bare path to a page the
      // import does not take would break on the site, so it keeps only its words.
      const full = /^(https?:)?\/\//.test(href) ? URL.parse(href, current.url.href) : null
      return full && /^https?:$/.test(full.protocol) ? `[${content}](${full.href})` : content
    }
  })
  for (const [name, rule] of Object.entries(options.rules ?? {})) {
    turndown.addRule(name, {
      filter: node => rule.filter(node as unknown as WebNode),
      replacement: (content, node) => rule.replacement(content, node as unknown as WebNode)
    })
  }

  return options.pages.map(({ slug, url }, i) => {
    const document = documents.get(slug)
    const title = document?.querySelector(options.select.title)?.text.trim()
    const body = document?.querySelector(options.select.body)
    if (!title || !body) throw new Error(`${slug}: no title or text found`)
    // Code, not text.
    for (const node of body.querySelectorAll('script, style, noscript, template')) node.remove()
    unspanTables(body)
    options.tidy?.(body)
    headTables(body)
    current.url = new URL(url)
    const markdown = turndown
      .turndown(body.innerHTML)
      .replace(/­/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
    const text = body.structuredText
      .replace(/\u00ad/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
    return { slug, url, page: i + 1, title, markdown, text }
  })
}

/**
 * The extract `kithtown-rules find` searches: every page's title and plain text after its
 * `<!-- page N -->` marker, so a hit cites `Book p.N` as a PDF's does.
 */
export function webExtract(pages: readonly WebSrdPage[]): string {
  return pages
    .map(page => `<!-- page ${page.page} -->\n${page.title}\n\n${page.text}`)
    .join('\n\n')
    .concat('\n')
}

/** Writes `webExtract` to `<dir>/<book>.txt`, where `findExtractDir` finds `rules/extracted`. */
export function writeWebExtract(dir: string, book: string, pages: readonly WebSrdPage[]): string {
  const file = join(dir, `${book}.txt`)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, webExtract(pages))
  return file
}
