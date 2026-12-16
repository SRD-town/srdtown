// <st-live>: the one live dashboard every site shares, the screen a table plays
// from (SalvageUnion.io's Play and Mediator screens, Duality Town's live table,
// Kith.town's session in progress, the Discord Activity). Each site draws it in
// its own style (through parts); what changes by game and role is what goes in
// the regions, never the layout.
//
//   <st-live open="main" main-label="Opposition" side-label="Table" bottom-label="Feed">
//     <header slot="bar">‹ Game · title · role · 3 of 4 here · Stop · ⋯</header>
//     <div slot="strip">Table notices</div>
//     <div slot="pinned">the live vitals, on a phone</div>
//     <section>the main area: the game's own panel</section>
//     <section slot="side">the table: a seat per player</section>
//     <section slot="bottom">trackers and clocks</section>
//     <section slot="bottom">the roll feed</section>
//     <div slot="foot">the connection line</div>
//     <div slot="focus">table mode's one screen</div>
//   </st-live>
//
// - On a wide screen (the host 64rem or more): a thin top bar, then the main
//   area with the side column to its right, the bottom row under both, the foot
//   last. The main area grows to `--st-live-main-max` (no cap by default) and the
//   group stands centred in any spare width; the side column is
//   `--st-live-side` wide (20rem) and the bottom row `--st-live-bottom` tall
//   (13rem). Each `bottom` child is one cell of the row, side by side.
// - On a narrow one: the main area fills the screen and the regions are tabs at
//   the foot, at thumb height, named by `main-label`, `side-label` and
//   `bottom-label` in the site's words. A region that is not open stays in the
//   page, hidden, so a half-typed field survives a switch, and each keeps its
//   scroll. `pinned` shows above every region here, and `foot` gives way to
//   the tabs (it shows when there are none).
// - `open` is the open region (`main`, `side` or `bottom`). Choosing a tab sets it
//   and fires `st-live-open` with `{ open }`. `waiting` lists regions whose tab
//   carries a dot (something there waits on the reader), `waiting-label` says
//   so in the site's words.
// - `mode="table"`: a phone flat on the table. The `focus` slot takes the
//   regions' place and the tabs go, and the screen is kept awake while it shows.
// - The host takes the window's height below its own top, and each region
//   scrolls inside itself: a live screen is a whole screen, like an app. `foot`
//   is a status line (the connection), not the site's footer: on a phone it
//   gives way to the tabs. A site footer that must show (an attribution) goes
//   in a region, or set `--st-live-height` to leave room for it after the host.
//   `refit()` re-measures when something above changes.
import { css, html, nothing } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, PropertyValues, TemplateResult } from 'lit'
import {
  StElement,
  define,
  emit,
  hasDefaultContent,
  hasSlotted,
  slotFilled,
  watchChildren
} from './internal/element'
import { tokens } from './internal/styles'

/** A region of the live dashboard: what a tab opens on a narrow screen. */
export type LiveRegion = 'main' | 'side' | 'bottom'
/** `play` is the screen; `table` swaps the regions for the `focus` slot and keeps the screen awake. */
export type LiveMode = 'play' | 'table'

export type StLiveOpenEvent = CustomEvent<{ readonly open: LiveRegion }>

const REGIONS: readonly LiveRegion[] = ['main', 'side', 'bottom']
/** The least height, in px, the dashboard takes before it falls back to a whole window. */
const FLOOR = 320

interface WakeLockSentinelLike {
  release(): Promise<void>
  addEventListener?(type: 'release', listener: () => void): void
}
interface WakeLockLike {
  request(type: 'screen'): Promise<WakeLockSentinelLike>
}

export class StLive extends StElement {
  static override styles: CSSResultGroup = [
    tokens,
    css`
      :host {
        display: block;
        block-size: var(--st-live-height, var(--_fill, 100dvh));
        overflow: hidden;
        color: var(--_ink);
        font: var(--_text-md) / 1.45 var(--_font-body);
      }
      /* The container is the shell, so the frame inside it can answer to its width. */
      .shell {
        container: st-live / inline-size;
        block-size: 100%;
      }
      .frame {
        display: grid;
        grid-template-rows: auto auto auto minmax(0, 1fr) auto;
        grid-template-areas: 'bar' 'strip' 'pinned' 'body' 'tabs';
        block-size: 100%;
        inline-size: 100%;
      }
      [part='bar'] {
        grid-area: bar;
        min-inline-size: 0;
      }
      [part='strip'] {
        grid-area: strip;
        min-inline-size: 0;
      }
      [part='pinned'] {
        grid-area: pinned;
        min-inline-size: 0;
      }
      .body {
        grid-area: body;
        display: grid;
        grid-template-areas: 'region';
        min-block-size: 0;
        min-inline-size: 0;
      }
      [part='main'],
      [part='side'],
      [part='bottom'],
      [part='focus'] {
        grid-area: region;
        min-block-size: 0;
        min-inline-size: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
      }
      [part='bottom'] {
        display: grid;
        align-content: start;
        gap: var(--_space-3);
      }
      [part='foot'] {
        display: none;
        min-inline-size: 0;
      }
      /* Narrow with no tab row: the foot takes the tabs' place. */
      @container st-live (width < 64rem) {
        .frame.no-tabs [part='foot'] {
          display: block;
          grid-area: tabs;
        }
      }
      [part='tabs'] {
        grid-area: tabs;
        display: flex;
        border-block-start: var(--_border) solid var(--_line);
        background: var(--_raised);
      }
      [part~='tab'] {
        flex: 1 1 0;
        position: relative;
        min-block-size: var(--_tap);
        padding: 0 var(--_space-2);
        border: 0;
        background: none;
        color: var(--_ink-muted);
        font: inherit;
        cursor: pointer;
      }
      [part~='tab'][aria-selected='true'] {
        color: var(--_ink);
        box-shadow: inset 0 3px 0 var(--_brand);
      }
      [part='dot'] {
        display: inline-block;
        inline-size: 0.5rem;
        block-size: 0.5rem;
        margin-inline-start: var(--_space-1);
        border-radius: 50%;
        background: var(--_accent);
        vertical-align: middle;
      }
      /* Narrow: only the open region shows; the others stay mounted. */
      @container st-live (width < 64rem) {
        .body:not(.open-side) [part='side'],
        .body:not(.open-bottom) [part='bottom'],
        .body:not(.open-main) [part='main'] {
          display: none;
        }
      }
      /* Wide: main and side side by side, the bottom row under both, centred. */
      @container st-live (width >= 64rem) {
        .frame {
          grid-template-areas: 'bar' 'strip' 'body' 'foot';
          grid-template-rows: auto auto minmax(0, 1fr) auto;
        }
        [part='pinned'],
        [part='tabs'] {
          display: none;
        }
        [part='foot'] {
          display: block;
          grid-area: foot;
          min-inline-size: 0;
        }
        .body {
          grid-template-areas: 'main side' 'bottom bottom';
          grid-template-columns: minmax(0, var(--st-live-main-max, 1fr)) minmax(0, var(--st-live-side, 20rem));
          grid-template-rows: minmax(0, 1fr) var(--st-live-bottom, 13rem);
          justify-content: center;
          gap: var(--st-live-gap, var(--_space-3));
          padding: var(--st-live-gap, var(--_space-3));
        }
        [part='main'] {
          grid-area: main;
        }
        [part='side'] {
          grid-area: side;
        }
        [part='bottom'] {
          grid-area: bottom;
          grid-auto-flow: column;
          grid-auto-columns: minmax(0, 1fr);
          align-content: stretch;
          overflow: hidden;
        }
        /* Each cell of the bottom row scrolls inside itself. */
        [part='bottom'] ::slotted(*) {
          min-block-size: 0;
          overflow-y: auto;
          overscroll-behavior: contain;
        }
        /* The Astro component's one wrapper round the bottom cells: the row's
           columns pass through it, and its cells scroll (a light-DOM rule). */
        [part='bottom'] ::slotted([data-st-live-cells]) {
          display: grid;
          grid-column: 1 / -1;
          grid-auto-flow: column;
          grid-auto-columns: minmax(0, 1fr);
          gap: var(--_space-3);
          overflow: hidden;
        }
        .body.no-side {
          grid-template-areas: 'main' 'bottom';
          grid-template-columns: minmax(0, var(--st-live-main-max, 1fr));
        }
        .body.no-bottom {
          grid-template-rows: minmax(0, 1fr);
        }
      }
      /* Table mode: the focus screen in the regions' place, at any width. */
      :host([mode='table']) [part='main'],
      :host([mode='table']) [part='side'],
      :host([mode='table']) [part='bottom'],
      :host([mode='table']) [part='tabs'],
      :host([mode='table']) [part='pinned'] {
        display: none;
      }
      :host([mode='table']) .body {
        grid-template-areas: 'region';
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: minmax(0, 1fr);
      }
      [hidden] {
        display: none !important;
      }
    `
  ]

  static override properties: PropertyDeclarations = {
    slots: { type: String },
    open: { type: String, reflect: true },
    mode: { type: String, reflect: true },
    mainLabel: { type: String, attribute: 'main-label' },
    sideLabel: { type: String, attribute: 'side-label' },
    bottomLabel: { type: String, attribute: 'bottom-label' },
    tabsLabel: { type: String, attribute: 'tabs-label' },
    waiting: { type: String },
    waitingLabel: { type: String, attribute: 'waiting-label' },
    filled: { state: true }
  }

  /** The open region on a narrow screen. */
  declare open: LiveRegion
  /** `play`, or `table` for a phone flat on the table. */
  declare mode: LiveMode
  /** The tabs' names, in the site's words. */
  declare mainLabel: string
  declare sideLabel: string
  declare bottomLabel: string
  /** What a screen reader calls the tab row. */
  declare tabsLabel: string
  /** Regions whose tab carries a dot, space-separated. */
  declare waiting: string | undefined
  /** What a screen reader hears for the dot. */
  declare waitingLabel: string
  /** On a server-rendered page, the slots it fills (`default` for the unnamed one); the Astro component sets it. */
  declare slots: string | undefined
  declare filled: Readonly<Record<string, boolean>> | undefined

  #stop: (() => void) | undefined
  #scroll = new Map<LiveRegion, number>()
  #restore = false
  #lock: WakeLockSentinelLike | undefined
  #locking = false
  #onVisible = (): void => {
    void this.#keepAwake()
  }
  #onResize = (): void => {
    this.#fill()
  }
  #frame = 0
  // A resize the frame's own height caused would loop inside one observer
  // pass (and the browser reports that as an error), so refill next frame.
  #onObserved = (): void => {
    if (this.#frame !== 0) return
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0
      this.#fill()
    })
  }
  #resize: ResizeObserver | undefined

  constructor() {
    super()
    this.open = 'main'
    this.mode = 'play'
    this.mainLabel = 'Main'
    this.sideLabel = 'Table'
    this.bottomLabel = 'More'
    this.tabsLabel = 'Live'
    this.waitingLabel = 'Something is waiting'
  }

  override connectedCallback(): void {
    super.connectedCallback()
    this.#stop = watchChildren(this, () => {
      this.filled = {
        default: hasDefaultContent(this),
        bar: hasSlotted(this, 'bar'),
        strip: hasSlotted(this, 'strip'),
        pinned: hasSlotted(this, 'pinned'),
        side: hasSlotted(this, 'side'),
        bottom: hasSlotted(this, 'bottom'),
        foot: hasSlotted(this, 'foot'),
        focus: hasSlotted(this, 'focus')
      }
    })
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.#onResize)
      document.addEventListener('visibilitychange', this.#onVisible)
      if (typeof ResizeObserver !== 'undefined') {
        this.#resize = new ResizeObserver(this.#onObserved)
        this.#resize.observe(document.body)
      }
    }
    // Moved in the page: ask for the lock again (disconnecting let it go).
    if (this.hasUpdated) {
      this.#fill()
      void this.#keepAwake()
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.#stop?.()
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.#onResize)
      document.removeEventListener('visibilitychange', this.#onVisible)
    }
    this.#resize?.disconnect()
    if (this.#frame !== 0) cancelAnimationFrame(this.#frame)
    this.#frame = 0
    void this.#release()
  }

  protected override firstUpdated(): void {
    this.#fill()
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('open') && !REGIONS.includes(this.open)) this.open = 'main'
    // Leaving a region: keep where it was scrolled, since a hidden region forgets.
    const before = changed.get('open') as LiveRegion | undefined
    if (before !== undefined) {
      const left = this.renderRoot.querySelector?.(`[part='${before}']`)
      if (left instanceof HTMLElement) this.#scroll.set(before, left.scrollTop)
      // Only a region that was hidden lost its place; on a wide screen nothing was.
      const coming = this.renderRoot.querySelector?.(`[part='${this.open}']`)
      this.#restore = coming instanceof HTMLElement && getComputedStyle(coming).display === 'none'
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has('open')) {
      const shown = this.renderRoot.querySelector(`[part='${this.open}']`)
      const top = this.#scroll.get(this.open)
      if (this.#restore && shown instanceof HTMLElement && top !== undefined) shown.scrollTop = top
      this.#restore = false
      this.#scroll.delete(this.open)
    }
    if (changed.has('mode')) void this.#keepAwake()
  }

  /**
   * Fits the frame again: the window's height below the host's top, less its
   * own bottom margin. Called on resize; call it when something above the
   * dashboard comes or goes without resizing the page (a banner in a
   * screen-tall shell).
   */
  refit(): void {
    this.#fill()
  }

  #fill(): void {
    if (typeof window === 'undefined') return
    // The host's top on the page, not in the viewport, so a scrolled page never
    // reads as a taller window. What belongs under the dashboard goes in its
    // foot; with too little room left, take a whole window.
    const top = this.getBoundingClientRect().top + window.scrollY
    const margin = Number.parseFloat(getComputedStyle(this).marginBottom) || 0
    const fill = window.innerHeight - top - margin
    this.style.setProperty('--_fill', fill >= FLOOR ? `${fill}px` : '100dvh')
  }

  #wantsAwake(): boolean {
    return (
      this.mode === 'table' &&
      this.isConnected &&
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible'
    )
  }

  /** In table mode, while the page shows, the screen stays awake; otherwise the lock goes. */
  async #keepAwake(): Promise<void> {
    if (!this.#wantsAwake()) {
      await this.#release()
      return
    }
    const wakeLock = (navigator as Navigator & { wakeLock?: WakeLockLike }).wakeLock
    if (this.#lock !== undefined || this.#locking || wakeLock === undefined) return
    this.#locking = true
    try {
      const lock = await wakeLock.request('screen')
      // The mode may have changed, or the host gone, while the request waited.
      if (this.#wantsAwake()) {
        this.#lock = lock
        // The browser can drop the lock itself (power saving); forget it, so the next visit asks again.
        lock.addEventListener?.('release', () => {
          if (this.#lock === lock) this.#lock = undefined
        })
      } else await lock.release().catch(() => undefined)
    } catch {
      // Refused (battery saver, no user gesture yet): the screen may sleep.
    } finally {
      this.#locking = false
    }
  }

  async #release(): Promise<void> {
    const lock = this.#lock
    this.#lock = undefined
    await lock?.release().catch(() => undefined)
  }

  #has(name: string): boolean {
    return slotFilled(this.filled?.[name], this.slots, name)
  }

  /**
   * The region on screen: the open one, or the main area while the open one
   * has nothing in it (its content may still be loading, so `open` is kept and
   * the region shows once it fills).
   */
  #showing(): LiveRegion {
    return this.open === 'main' || this.#has(this.open) ? this.open : 'main'
  }

  #choose(region: LiveRegion): void {
    if (region === this.open) return
    this.open = region
    emit(this, 'st-live-open', { open: region })
  }

  #onKey(event: KeyboardEvent, tabs: readonly LiveRegion[]): void {
    const at = tabs.indexOf(this.#showing())
    const to =
      event.key === 'ArrowRight'
        ? (at + 1) % tabs.length
        : event.key === 'ArrowLeft'
          ? (at - 1 + tabs.length) % tabs.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? tabs.length - 1
              : -1
    const region = tabs[to]
    if (region === undefined) return
    event.preventDefault()
    this.#choose(region)
    void this.updateComplete.then(() => {
      this.renderRoot.querySelector<HTMLElement>(`#tab-${region}`)?.focus()
    })
  }

  protected override render(): TemplateResult {
    const hasSide = this.#has('side')
    const hasBottom = this.#has('bottom')
    const tabs = REGIONS.filter(r => r === 'main' || (r === 'side' ? hasSide : hasBottom))
    const waiting = new Set((this.waiting ?? '').split(/\s+/).filter(Boolean))
    const label: Record<LiveRegion, string> = {
      main: this.mainLabel,
      side: this.sideLabel,
      bottom: this.bottomLabel
    }
    const table = this.mode === 'table'
    const open = this.#showing()
    const tabRow = tabs.length >= 2 && !table
    return html`<div class="shell"><div class="frame ${tabRow ? '' : 'no-tabs'}" part="frame">
      <div part="bar" ?hidden=${!this.#has('bar')}><slot name="bar"></slot></div>
      <div part="strip" ?hidden=${!this.#has('strip')}><slot name="strip"></slot></div>
      <div part="pinned" ?hidden=${!this.#has('pinned')}><slot name="pinned"></slot></div>
      <div class="body open-${open} ${hasSide ? '' : 'no-side'} ${hasBottom ? '' : 'no-bottom'}" part="body">
        ${REGIONS.map(
          r => html`<section
            part=${r}
            id=${`region-${r}`}
            role="tabpanel"
            aria-labelledby=${`tab-${r}`}
            ?hidden=${r !== 'main' && !(r === 'side' ? hasSide : hasBottom)}
          >
            ${r === 'main' ? html`<slot></slot>` : html`<slot name=${r}></slot>`}
          </section>`
        )}
        ${table ? html`<div part="focus"><slot name="focus"></slot></div>` : nothing}
      </div>
      <div part="foot" ?hidden=${!this.#has('foot')}><slot name="foot"></slot></div>
      <div part="tabs" role="tablist" aria-label=${this.tabsLabel} ?hidden=${!tabRow}>
        ${tabs.map(
          r => html`<button
            type="button"
            part=${r === open ? 'tab tab-open' : 'tab'}
            role="tab"
            id=${`tab-${r}`}
            aria-selected=${r === open ? 'true' : 'false'}
            aria-controls=${`region-${r}`}
            tabindex=${r === open ? 0 : -1}
            @click=${() => this.#choose(r)}
            @keydown=${(event: KeyboardEvent) => this.#onKey(event, tabs)}
          >
            ${label[r]}${waiting.has(r) ? html`<span part="dot" role="img" aria-label=${this.waitingLabel}></span>` : nothing}
          </button>`
        )}
      </div>
    </div></div>`
  }
}

define('st-live', StLive)

declare global {
  interface HTMLElementTagNameMap {
    'st-live': StLive
  }
  interface HTMLElementEventMap {
    'st-live-open': StLiveOpenEvent
  }
}
