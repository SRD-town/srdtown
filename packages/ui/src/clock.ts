// <st-clock>: a progress clock, a circle cut into `segments` (4, 6, 8…) of
// which `value` are filled: Duality Town's countdowns, a Forged in the Dark
// clock, a long project. `label` names it ("Reinforcements"), shown under the
// circle and read by a screen reader; `value-text` says the count in the site's
// words ("2 of 6").
//
// With `editable` the reader sets it: a slider whose segments are pressed, see
// ./internal/count.ts. Without it, it is a picture of the count.
//
//   <st-clock label="Reinforcements" segments="6" value="2" editable></st-clock>
//
// Parts: `clock` (the circle), `segment`, `segment filled`, `label`.
// `--st-clock-size` sizes the circle.
import { css, html, nothing, svg } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, SVGTemplateResult, TemplateResult } from 'lit'
import { change, clamp, keyed, pressed } from './internal/count'
import { StElement, define } from './internal/element'
import { tokens } from './internal/styles'

export type { StCountChangeEvent } from './internal/count'

const R = 48

/** One segment's wedge, from the top, clockwise. */
function wedge(index: number, of: number): string {
  if (of === 1) return `M 50 2 A ${R} ${R} 0 1 1 49.99 2 Z`
  const at = (step: number): string => {
    const turn = (step / of) * 2 * Math.PI
    return `${(50 + R * Math.sin(turn)).toFixed(3)} ${(50 - R * Math.cos(turn)).toFixed(3)}`
  }
  return `M 50 50 L ${at(index)} A ${R} ${R} 0 0 1 ${at(index + 1)} Z`
}

export class StClock extends StElement {
  static override styles: CSSResultGroup = [
    tokens,
    css`
      :host {
        display: inline-grid;
        justify-items: center;
        gap: var(--_space-1);
      }
      [part='clock'] {
        display: block;
        inline-size: var(--st-clock-size, 4rem);
        block-size: var(--st-clock-size, 4rem);
        border-radius: 50%;
      }
      svg {
        display: block;
        inline-size: 100%;
        block-size: 100%;
        overflow: visible;
      }
      [part~='segment'] {
        fill: var(--_raised);
        stroke: var(--_line-strong);
        stroke-width: 2;
        stroke-linejoin: round;
        transition: fill var(--_motion);
      }
      [part~='filled'] {
        fill: var(--_brand);
      }
      :host([editable]) [part~='segment'] {
        cursor: pointer;
      }
      :host([editable]) [part='clock']:focus-visible {
        outline: 2px solid var(--_focus);
        outline-offset: 2px;
      }
      [part='label'] {
        max-inline-size: 10rem;
        color: var(--_ink-muted);
        font: 600 var(--_text-sm) / 1.3 var(--_font-body);
        text-align: center;
      }
    `
  ]

  static override properties: PropertyDeclarations = {
    value: { type: Number },
    segments: { type: Number },
    label: { type: String },
    valueText: { type: String, attribute: 'value-text' },
    editable: { type: Boolean, reflect: true }
  }

  /** How many segments are filled. */
  declare value: number
  /** How many segments the circle has. */
  declare segments: number
  /** Its name, shown under it. */
  declare label: string | undefined
  /** The count in the site's words; by default "value of segments". */
  declare valueText: string | undefined
  /** The reader can set it. */
  declare editable: boolean

  constructor() {
    super()
    this.value = 0
    this.segments = 4
    this.editable = false
  }

  #onKey(event: KeyboardEvent, most: number, value: number): void {
    const next = keyed(value, most, event.key)
    if (next === undefined) return
    event.preventDefault()
    change(this, next)
  }

  #wedges(most: number, value: number): SVGTemplateResult[] {
    return Array.from(
      { length: most },
      (_, i) =>
        svg`<path
          part=${i < value ? 'segment filled' : 'segment'}
          d=${wedge(i, most)}
          @click=${this.editable ? () => change(this, pressed(value, i)) : nothing}
        ></path>`
    )
  }

  protected override render(): TemplateResult {
    const most = Math.max(1, Math.round(this.segments) || 1)
    const value = clamp(this.value, most)
    const text = this.valueText ?? `${value} of ${most}`
    const circle = svg`<svg viewBox="0 0 100 100" aria-hidden="true">${this.#wedges(most, value)}</svg>`
    const face = this.editable
      ? html`<div
          part="clock"
          role="slider"
          tabindex="0"
          aria-label=${this.label ?? ''}
          aria-valuemin="0"
          aria-valuemax=${most}
          aria-valuenow=${value}
          aria-valuetext=${text}
          @keydown=${(event: KeyboardEvent) => this.#onKey(event, most, value)}
        >${circle}</div>`
      : html`<div part="clock" role="img" aria-label=${this.label ? `${this.label}: ${text}` : text}>${circle}</div>`
    return html`${face}${this.label ? html`<span part="label" aria-hidden="true">${this.label}</span>` : nothing}`
  }
}

define('st-clock', StClock)

declare global {
  interface HTMLElementTagNameMap {
    'st-clock': StClock
  }
}
