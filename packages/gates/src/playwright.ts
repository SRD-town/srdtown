/// <reference lib="dom" />

/**
 * The Kith.town half of a site's Playwright specs: what every kit site agrees
 * on that a generic preset cannot know. The preset itself (config, axe,
 * shot, gallery) is jrvs-works/ci's `jrvs-works-ci/playwright`; this adds
 *
 * - `kitSettled`: waits until an Astro page is what a reader sees (its
 *   eager and on-screen islands mounted, no loading skeleton, nothing
 *   `aria-busy`), for `scanPages({ settled: kitSettled })` and any spec;
 * - `needlessScroll`: the No needless scrolling rule (Jrvs), measured: a page
 *   scrolls only when its content demands it, and the footer sits in the flow
 *   at the foot of a short page, never fixed.
 *
 * ```ts
 * import { kitSettled, needlessScroll } from '@kithtown/gates/playwright'
 * await kitSettled(page)
 * expect(await needlessScroll(page)).toEqual([])
 * ```
 *
 * Playwright stays the site's: the page is typed by the two calls used.
 */

/** The slice of a Playwright `Page` these helpers call. */
export interface KitPage {
  evaluate<R, A>(fn: (arg: A) => R | Promise<R>, arg: A): Promise<R>
  waitForTimeout(ms: number): Promise<void>
}

/** An island as `kitSettled` reads it. */
export interface IslandState {
  /** Its `client` directive: `load`, `idle`, `visible`, `interaction`, `only`… */
  client: string
  component: string
  /** Astro drops `ssr` once it has hydrated the island. */
  ssr: boolean
  /** A `[data-standin]` child still stands in for it. */
  standin: boolean
  /** `data-island-skipped`: never mounts on this load. */
  skipped: boolean
  /** Its content's box (an island is `display: contents`) meets the viewport. */
  onScreen: boolean
  /** For `client:media`, whether its query matches; true for every other directive. */
  mediaMatches: boolean
}

/** What `kitSettled` reads off the page each poll. */
export interface SettleState {
  ready: boolean
  islands: IslandState[]
  skeleton: boolean
  busy: boolean
}

/** Whether an island should have mounted by now: Astro's own directives, when their condition holds. */
function due(island: IslandState): boolean {
  if (island.skipped) return false
  switch (island.client) {
    case 'load':
    case 'idle':
    case 'only':
      return true
    case 'visible':
      return island.onScreen
    case 'media':
      return island.mediaMatches
    default:
      // A custom directive (`interaction`) waits on the reader: its server markup is the page.
      return false
  }
}

/** Why the page is not yet what a reader sees, or '' once it is. */
export function unsettledReason(state: SettleState): string {
  if (!state.ready) return 'the document is still loading'
  const waiting = state.islands
    .filter(due)
    .filter(i => i.ssr || i.standin)
    .map(i => i.component)
  if (waiting.length > 0) return `unmounted island(s): ${waiting.join(', ')}`
  if (state.skeleton) return 'a loading skeleton is still showing'
  return state.busy ? 'a region is still busy' : ''
}

/** Reads `SettleState` in the page. */
function readSettleState(): SettleState {
  // An island is `display: contents`: its own box is empty, its children's are the page.
  const boxes = (el: Element): DOMRect[] =>
    el.getClientRects().length > 0 ? [el.getBoundingClientRect()] : [...el.children].flatMap(boxes)
  const islands = [...document.querySelectorAll('astro-island')].map(el => {
    const query = el.getAttribute('opts')
    let media = ''
    try {
      media = query ? String(JSON.parse(query).value ?? '') : ''
    } catch {
      media = ''
    }
    return {
      client: el.getAttribute('client') ?? '',
      component: el.getAttribute('component-export') ?? '?',
      ssr: el.hasAttribute('ssr'),
      standin: el.querySelector(':scope > [data-standin]') !== null,
      skipped: el.hasAttribute('data-island-skipped'),
      onScreen: boxes(el).some(
        box => box.bottom >= 0 && box.top <= innerHeight && box.right >= 0 && box.left <= innerWidth
      ),
      mediaMatches:
        el.getAttribute('client') !== 'media' || (media !== '' && matchMedia(media).matches)
    }
  })
  return {
    ready: document.readyState === 'complete',
    islands,
    skeleton: document.querySelector('[role="status"][aria-label="Loading"]') !== null,
    busy: document.querySelector('[aria-busy="true"]') !== null
  }
}

/**
 * Resolves once `unsettledReason` is empty twice in a row, a frame apart;
 * throws with the reason after `timeout` ms (default 15000).
 */
export async function kitSettled(
  page: KitPage,
  { timeout = 15_000 }: { timeout?: number } = {}
): Promise<void> {
  const deadline = Date.now() + timeout
  let streak = 0
  let why = ''
  while (Date.now() < deadline) {
    why = unsettledReason(await page.evaluate(readSettleState, undefined))
    streak = why === '' ? streak + 1 : 0
    if (streak >= 2) return
    await page.waitForTimeout(50)
  }
  throw new Error(`the page did not settle within ${timeout} ms: ${why}`)
}

/** What `needlessScroll` measures, in CSS pixels. */
export interface ScrollState {
  viewportHeight: number
  scrollHeight: number
  /** The footer's position (`static`, `fixed`…) and bottom edge, or null without one. */
  footer: { position: string; bottom: number } | null
  /** How far `main` reaches below its own content: height it took, not needed. */
  mainSlack: number
}

/** Each way the page breaks the rule, or [] when it holds. 1px of rounding is allowed. */
export function needlessScrollFindings(state: ScrollState): string[] {
  const found: string[] = []
  const scrolls = state.scrollHeight > state.viewportHeight + 1
  if (state.footer && (state.footer.position === 'fixed' || state.footer.position === 'sticky'))
    found.push(`the footer is ${state.footer.position}: it belongs in the flow`)
  if (scrolls && state.mainSlack > 1)
    found.push(
      `the page scrolls ${state.scrollHeight - state.viewportHeight}px but main is ${Math.round(state.mainSlack)}px taller than its content`
    )
  if (!scrolls && state.footer && Math.abs(state.footer.bottom - state.viewportHeight) > 1)
    found.push(
      `a short page's footer ends at ${Math.round(state.footer.bottom)}px, not the foot of the screen (${state.viewportHeight}px)`
    )
  return found
}

/** Reads `ScrollState` in the page, scrolled to the top. */
function readScrollState(): ScrollState {
  scrollTo(0, 0)
  // The page's footer: the last one outside `main` and any article (a card's byline is not it).
  const footer =
    [...document.querySelectorAll('footer, st-footer')]
      .filter(f => !f.closest('main, article, section, aside'))
      .at(-1) ?? null
  const main = document.querySelector('main')
  // Where an element's content ends, margin included; `display: contents` (an island) by its children.
  const ends = (el: Element): number[] => {
    if (el.getClientRects().length === 0) return [...el.children].flatMap(ends)
    const margin = Number.parseFloat(getComputedStyle(el).marginBottom) || 0
    return [el.getBoundingClientRect().bottom + margin]
  }
  let mainSlack = 0
  if (main) {
    const box = main.getBoundingClientRect()
    const padding = Number.parseFloat(getComputedStyle(main).paddingBottom) || 0
    const content = [...main.children].flatMap(ends)
    if (content.length > 0) mainSlack = box.bottom - padding - Math.max(...content)
  }
  return {
    viewportHeight: innerHeight,
    scrollHeight: document.documentElement.scrollHeight,
    footer: footer
      ? {
          position: getComputedStyle(footer).position,
          bottom: footer.getBoundingClientRect().bottom
        }
      : null,
    mainSlack
  }
}

/** The No needless scrolling findings for the page as it stands: [] when it holds. */
export async function needlessScroll(page: KitPage): Promise<string[]> {
  return needlessScrollFindings(await page.evaluate(readScrollState, undefined))
}
