/**
 * Jrvs's "About the dev" bio, the one text every family site shows. Its source of truth is
 * `about.md` in github.com/jrvs-works/about; a site reads it at build with `loadAbout()` and
 * renders `heading` and `paragraphs` in its own look. When the fetch fails (offline, or the repo
 * is private and the build has no token), `loadAbout` uses `ABOUT_FALLBACK`, the copy shipped
 * here, so a build never breaks on it.
 *
 * The file's shape is a contract (that repo's `bun run check` holds it): one `# Heading` line,
 * then plain paragraphs separated by blank lines, whose only markup is `[label](https://…)`.
 */

/** Where `about.md` is read from: the raw file on jrvs-works/about's `main`. */
export const ABOUT_URL = 'https://raw.githubusercontent.com/jrvs-works/about/main/about.md'

/** The copy `loadAbout` falls back to. Keep it word for word with jrvs-works/about. */
export const ABOUT_FALLBACK = `# About the Dev

[Jrvs](https://alxjrvs.com/) is a third-generation Norman Rockwell painting. He enjoys TTRPGs, "Weird Al" Yankovic originals, and the 2010 DreamWorks Motion Picture Film "Megamind", among other things.
`

/** One run of a paragraph: plain text, or a link. */
export type AboutRun =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'link'; readonly text: string; readonly href: string }

/** The bio, parsed: the section's title and its paragraphs. */
export interface About {
  readonly heading: string
  readonly paragraphs: readonly (readonly AboutRun[])[]
  /** The markdown it was parsed from, for a site with its own renderer. */
  readonly markdown: string
  /** `live` when read from `ABOUT_URL`, `fallback` when it is the kit's copy. */
  readonly source: 'live' | 'fallback'
}

const LINK = /\[([^\]\n]+)\]\((https:\/\/[^)\s]+)\)/g

function runsOf(paragraph: string): AboutRun[] {
  const text = paragraph.replace(/\s*\n\s*/g, ' ').trim()
  const runs: AboutRun[] = []
  const end = [...text.matchAll(LINK)].reduce((from, match) => {
    const at = match.index ?? 0
    if (at > from) runs.push({ kind: 'text', text: text.slice(from, at) })
    runs.push({ kind: 'link', text: match[1] ?? '', href: match[2] ?? '' })
    return at + match[0].length
  }, 0)
  if (end < text.length) runs.push({ kind: 'text', text: text.slice(end) })
  return runs
}

/**
 * Parses `about.md`. HTML comments are dropped. Throws when the text breaks the shape: no
 * `# Heading` first, no paragraph, or markup other than a link.
 */
export function parseAbout(markdown: string, source: About['source'] = 'live'): About {
  const blocks = markdown
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim()
    .split(/\n\s*\n/)
  const heading = /^# (\S[^\n]*)$/.exec(blocks[0] ?? '')?.[1]?.trim()
  if (!heading) throw new Error('about.md must open with one `# Heading` line')
  const paragraphs = blocks.slice(1)
  if (paragraphs.length === 0) throw new Error('about.md has no paragraph under its heading')
  for (const para of paragraphs) {
    const bare = para.replace(LINK, '')
    if (/^\s*(#|[-+*] |\d+\. |>)/m.test(para) || /[*_`<>[\]]|\]\(/.test(bare)) {
      throw new Error(`about.md: only plain paragraphs and links: "${para.slice(0, 60)}"`)
    }
  }
  return { heading, paragraphs: paragraphs.map(runsOf), markdown, source }
}

/** What `loadAbout` may be given: a `fetch` to use, another address, a time limit. */
export interface LoadAboutOptions {
  readonly fetch?: (url: string, init?: { signal?: AbortSignal }) => Promise<Response>
  readonly url?: string
  /** Milliseconds before it gives up and falls back. Default 5000. */
  readonly timeoutMs?: number
  /** Told why it fell back. Default `console.warn`. */
  readonly warn?: (message: string) => void
}

/**
 * Reads the bio from jrvs-works/about, for a build. Never throws: on any failure (network,
 * HTTP status, a file that breaks the shape) it returns `ABOUT_FALLBACK`, parsed, and warns.
 */
export async function loadAbout(options: LoadAboutOptions = {}): Promise<About> {
  const url = options.url ?? ABOUT_URL
  const warn = options.warn ?? ((message: string) => console.warn(message))
  const get = options.fetch ?? ((u: string, init?: { signal?: AbortSignal }) => fetch(u, init))
  try {
    const response = await get(url, { signal: AbortSignal.timeout(options.timeoutMs ?? 5000) })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return parseAbout(await response.text(), 'live')
  } catch (error) {
    warn(
      `[about] ${url} not read (${error instanceof Error ? error.message : String(error)}); using the kit's copy`
    )
    return parseAbout(ABOUT_FALLBACK, 'fallback')
  }
}
