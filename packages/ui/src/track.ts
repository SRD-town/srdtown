// <st-track>: a run of marks that fill as a count rises, the trackers a live
// table watches: Duality Town's Fear, a pool of Hope, a crew's Heat, boxes of
// Stress. `value` of `max` marks are filled; `label` names it for a screen
// reader ("Fear") and `value-text` can say the count in the site's words
// ("4 of 12 Fear"). `shape` is `box` (the default) or `pip` (round).
//
// With `editable` the reader sets it: a slider whose marks are pressed, see
// ./internal/count.ts. Without it, it is a picture of the count.
//
//   <st-track label="Fear" max="12" value="4" editable></st-track>
//
// Parts: `track`, `mark`, and `mark filled` for a filled one. `--st-track-size`
// sizes a mark; the marks wrap where the row runs out of room.
import { css, html } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, TemplateResult } from 'lit'
import { change, clamp, keyed, pressed } from './internal/count'
import { StElement, define } from './internal/element'
import { tokens } from './internal/styles'

export type { StCountChangeEvent } from './internal/count'

/** How a mark is drawn. */
export type TrackShape = 'box' | 'pip'

export class StTrack extends StElement {
  static override styles: CSSResultGroup = [
    tokens,
    css`
      :host {
        display: inline-block;
        max-inline-size: 100%;
      }
      [part='track'] {
        display: flex;
        flex-wrap: wrap;
        gap: var(--_space-1);
        border-radius: var(--_radius);
      }
      [part~='mark'] {
        box-sizing: border-box;
        inline-size: var(--st-track-size, 1.25rem);
        block-size: var(--st-track-size, 1.25rem);
        padding: 0;
        border: 2px solid var(--_line-strong);
        border-radius: calc(var(--_radius) / 2);
        background: var(--_raised);
        transition: background var(--_motion);
      }
      :host([shape='pip']) [part~='mark'] {
        border-radius: 50%;
      }
      [part~='filled'] {
        border-color: var(--_brand);
        background: var(--_brand);
      }
      :host([editable]) [part~='mark'] {
        cursor: pointer;
      }
      :host([editable]) [part='track']:focus-visible {
        outline: 2px solid var(--_focus);
        outline-offset: 2px;
      }
    `
  ]

  static override properties: PropertyDeclarations = {
    value: { type: Number },
    max: { type: Number },
    label: { type: String },
    valueText: { type: String, attribute: 'value-text' },
    shape: { type: String, reflect: true },
    editable: { type: Boolean, reflect: true }
  }

  /** How many marks are filled. */
  declare value: number
  /** How many marks there are. */
  declare max: number
  /** Its name for a screen reader. */
  declare label: string | undefined
  /** The count in the site's words; by default "value of max". */
  declare valueText: string | undefined
  declare shape: TrackShape
  /** The reader can set it. */
  declare editable: boolean

  constructor() {
    super()
    this.value = 0
    this.max = 0
    this.shape = 'box'
    this.editable = false
  }

  #onKey(event: KeyboardEvent, most: number, value: number): void {
    const next = keyed(value, most, event.key)
    if (next === undefined) return
    event.preventDefault()
    change(this, next)
  }

  protected override render(): TemplateResult {
    const most = Math.max(0, Math.round(this.max) || 0)
    const value = clamp(this.value, most)
    const text = this.valueText ?? `${value} of ${most}`
    const marks = Array.from({ length: most }, (_, i) => i)
    if (!this.editable) {
      return html`<div part="track" role="img" aria-label=${this.label ? `${this.label}: ${text}` : text}>
        ${marks.map(i => html`<span part=${i < value ? 'mark filled' : 'mark'}></span>`)}
      </div>`
    }
    return html`<div
      part="track"
      role="slider"
      tabindex="0"
      aria-label=${this.label ?? ''}
      aria-valuemin="0"
      aria-valuemax=${most}
      aria-valuenow=${value}
      aria-valuetext=${text}
      @keydown=${(event: KeyboardEvent) => this.#onKey(event, most, value)}
    >
      ${marks.map(
        i => html`<span
          part=${i < value ? 'mark filled' : 'mark'}
          @click=${() => change(this, pressed(value, i))}
        ></span>`
      )}
    </div>`
  }
}

define('st-track', StTrack)

declare global {
  interface HTMLElementTagNameMap {
    'st-track': StTrack
  }
}
