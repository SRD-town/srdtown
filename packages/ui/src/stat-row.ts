// <st-stat-row>: one row of a character sheet's stats. A sheet has one or two:
// base stats (traits, Evasion), then the trackers you mark in play (Hit Points
// with the damage thresholds beside them, Stress, Armor). Each child is a cell;
// the cells share one strip, split by rules, and the `end` slot holds the
// row's buttons (Undo, Roll) at its far end. With `tiles` each cell stands on
// its own instead, for stats a site draws as separate tiles.
//
//   <st-stat-row label="Trackers">
//     <div>…Hit Points…</div><div>…Stress…</div>
//     <span slot="end"><button>Undo</button> <button title="2d12">Roll</button></span>
//   </st-stat-row>
//
// The row wraps where it runs out of room. Parts: `row` (the strip), `cells`,
// `end`. `--st-stat-row-rule` colours the rules between cells.
import { css, html } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, TemplateResult } from 'lit'
import { StElement, define, hasSlotted, slotFilled, watchChildren } from './internal/element'
import { tokens } from './internal/styles'

export class StStatRow extends StElement {
  static override styles: CSSResultGroup = [
    tokens,
    css`
      :host {
        display: block;
        min-inline-size: 0;
      }
      .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--_space-2) 0;
        padding: var(--_space-2) var(--_space-3);
        border: var(--_border) solid var(--_line);
        border-radius: var(--_radius);
        background: var(--_raised);
      }
      .cells {
        display: flex;
        flex: 1 1 auto;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--_space-2) 0;
        min-inline-size: 0;
      }
      slot:not([name])::slotted(*) {
        padding-inline: var(--_space-3);
      }
      slot:not([name])::slotted(:not(:first-child)) {
        border-inline-start: var(--_border) solid var(--st-stat-row-rule, var(--_line));
      }
      [part='end'] {
        display: flex;
        flex-wrap: wrap;
        gap: var(--_space-2);
        margin-inline-start: auto;
        padding-inline-start: var(--_space-3);
      }
      /* Tiles: each cell stands alone, side by side, with no strip behind them. */
      :host([tiles]) .row {
        padding: 0;
        border: 0;
        background: none;
      }
      :host([tiles]) .cells {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, var(--st-stat-row-tile, 8rem)), 1fr));
        gap: var(--_space-2);
        align-items: stretch;
      }
      :host([tiles]) slot:not([name])::slotted(*) {
        padding-inline: 0;
        border-inline-start: 0;
      }
      [hidden] {
        display: none;
      }
    `
  ]

  static override properties: PropertyDeclarations = {
    label: { type: String },
    tiles: { type: Boolean, reflect: true },
    slots: { type: String },
    hasEnd: { state: true }
  }

  /** What a screen reader calls the row ("Traits", "Trackers"); without it the row is not a group. */
  declare label: string | undefined
  /** Each cell stands on its own instead of sharing one strip. */
  declare tiles: boolean
  /** On a server-rendered page, the slots it fills; the Astro component sets it. */
  declare slots: string | undefined
  declare hasEnd: boolean | undefined

  constructor() {
    super()
    this.tiles = false
  }

  #stop: (() => void) | undefined

  override connectedCallback(): void {
    super.connectedCallback()
    this.#stop = watchChildren(this, () => {
      this.hasEnd = hasSlotted(this, 'end')
    })
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.#stop?.()
  }

  protected override render(): TemplateResult {
    const named = this.label !== undefined && this.label !== ''
    return html`<div class="row" part="row" role=${named ? 'group' : 'presentation'} aria-label=${named ? (this.label ?? '') : ''}>
      <div class="cells" part="cells"><slot></slot></div>
      <div part="end" ?hidden=${!slotFilled(this.hasEnd, this.slots, 'end')}><slot name="end"></slot></div>
    </div>`
  }
}

define('st-stat-row', StStatRow)
