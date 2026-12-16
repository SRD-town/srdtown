import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

/** A run of markdown text and the line it starts on. */
export interface MarkdownBlock {
  readonly line: number
  readonly text: string
}

/** Markdown split into blocks (blank-line separated; headings and list items apart), fences dropped. */
export function splitMarkdownBlocks(source: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = []
  let current: string[] = []
  let start = 0
  let inFence = false
  const flush = (): void => {
    if (current.length > 0) blocks.push({ line: start, text: current.join('\n') })
    current = []
  }
  for (const [index, line] of source.split('\n').entries()) {
    if (/^\s{0,3}(```|~~~)/.test(line)) {
      flush()
      inFence = !inFence
      continue
    }
    if (inFence) continue
    if (line.trim() === '' || /^#{1,6}\s/.test(line) || /^\s{0,3}(?:[-*+]|\d+[.)])\s/.test(line)) {
      flush()
    }
    if (line.trim() === '') continue
    if (current.length === 0) start = index + 1
    current.push(line)
  }
  flush()
  return blocks
}

/** The line of `index` within `block`. */
export const lineOf = (block: MarkdownBlock, index: number): number =>
  block.line + (block.text.slice(0, index).match(/\n/g)?.length ?? 0)

/** Every `.md` file at or below `dir`, sorted, repo-relative. */
export function markdownIn(root: string, dir: string): string[] {
  const full = join(root, dir)
  if (!existsSync(full)) return []
  const found: string[] = []
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    if (entry.isDirectory()) found.push(...markdownIn(root, `${dir}/${entry.name}`))
    else if (entry.name.endsWith('.md')) found.push(`${dir}/${entry.name}`)
  }
  return found.sort()
}

/**
 * Whether a path is gitignored at the repo root: absent in CI by design, so its existence proves
 * nothing. Reads the root `.gitignore`'s common rule shapes.
 */
export function gitignoredMatcher(root: string): (candidate: string) => boolean {
  const file = join(root, '.gitignore')
  if (!existsSync(file)) return () => false
  const rules = readFileSync(file, 'utf-8')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line !== '' && !line.startsWith('#') && !line.startsWith('!'))
  return candidate =>
    rules.some(line => {
      const rule = line.replace(/^\//, '')
      const bare = rule.replace(/\/$/, '')
      // An unanchored pattern with no inner slash matches that name at any depth.
      if (!line.startsWith('/') && !bare.includes('/') && !bare.includes('*')) {
        return candidate.split('/').includes(bare)
      }
      if (rule.startsWith('**/')) {
        const name = rule.slice(3)
        return candidate.startsWith(name) || candidate.includes(`/${name}`)
      }
      if (rule.endsWith('/*')) return candidate.startsWith(rule.slice(0, -1))
      if (rule.includes('*')) return false
      return candidate === rule || candidate.startsWith(rule.endsWith('/') ? rule : `${rule}/`)
    })
}

/** Repo-relative paths a doc imports by a line of its own (`@path`, relative to the doc). */
export function importsOf(doc: string, source: string): string[] {
  return [...source.matchAll(/^@(\S+)\s*$/gm)].map(match => join(dirname(doc), match[1] as string))
}

/** `text` with every `<…>` tag removed, repeated until none re-forms (`<a<b>>`). */
function stripTags(text: string): string {
  let out = text
  for (let prev = ''; prev !== out; ) {
    prev = out
    out = out.replace(/<[^>]+>/g, '')
  }
  return out
}

/**
 * A heading's anchor as GitHub renders it: link and code markup reduced to their text, lowercased,
 * every character but a letter, digit, space, `-` or `_` dropped, each space a `-`.
 */
export function headingSlug(heading: string): string {
  return stripTags(heading.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/`([^`]*)`/g, '$1'))
    .replace(/[*~]/g, '')
    .replace(/(^|\s)_+|_+(?=\s|$)/g, '$1')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-')
}

const HTML_ANCHOR = /<a\s+(?:id|name)="([^"]+)"/g

/** Every anchor in a markdown source, fences skipped: heading slugs (repeats `-1`, `-2`) and `<a id>`s. */
export function headingSlugs(source: string): Set<string> {
  const slugs = new Set<string>()
  const seen = new Map<string, number>()
  let inFence = false
  for (const line of source.split('\n')) {
    if (/^\s{0,3}(```|~~~)/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    for (const anchor of line.replace(/`[^`]*`/g, '').matchAll(HTML_ANCHOR)) {
      slugs.add(anchor[1] as string)
    }
    const heading = line.match(/^\s{0,3}#{1,6}\s+(.*?)(?:\s+#+)?\s*$/)
    if (!heading) continue
    const base = headingSlug(heading[1] as string)
    const repeat = seen.get(base) ?? 0
    seen.set(base, repeat + 1)
    slugs.add(repeat === 0 ? base : `${base}-${repeat}`)
  }
  return slugs
}

/**
 * Bounds of the sentence containing `index`. A sentence ends at `.!?;` plus any closing markup
 * before whitespace; every table row and list item is its own unit.
 */
export function sentenceBounds(text: string, index: number): [number, number] {
  const boundary = /[.!?;][*_)\]`'"]*(?=\s)|\n\s*\n|\n(?=\s*(?:\||[-*+]\s|\d+[.)]\s))/g
  let start = 0
  let end = text.length
  for (const m of text.matchAll(boundary)) {
    const at = m.index ?? 0
    if (at < index) start = at + m[0].length
    else {
      end = at
      break
    }
  }
  return [start, end]
}
