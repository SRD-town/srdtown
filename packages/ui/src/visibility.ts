// <st-visibility>: who can see a thing on a campaign page: a note, a
// countdown, an NPC. `audience="gm"` (the default) is for the person running
// the game only and shows a lock; `audience="shared"` is for everyone at the
// table. The words are the site's ("Mediator only"); left empty they read
// "GM only" and "Shared".
//
//   <st-visibility></st-visibility>
//   <st-visibility audience="shared"></st-visibility>
//   <st-visibility>Mediator only</st-visibility>
import { css, html, nothing } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, TemplateResult } from 'lit'
import { StElement, define, hasDefaultContent, slotFilled, watchChildren } from './internal/element'
import { tokens } from './internal/styles'

export type VisibilityAudience = 'gm' | 'shared'

export class StVisibility extends StElement {
  static override styles: CSSResultGroup = [
    tokens,
    css`
      :host {
        display: inline-flex;
        align-items: center;
        gap: 0.35em;
        border: var(--_border) solid currentColor;
        border-radius: var(--_radius);
        padding: 0 0.45em;
        color: var(--_ink-muted);
        font: 600 var(--_text-sm) / 1.4 var(--_font-body);
        white-space: nowrap;
        vertical-align: middle;
      }
      :host([audience='gm']) {
        color: var(--_accent);
      }
      svg {
        flex: none;
        inline-size: 0.85em;
        block-size: 0.85em;
      }
    `
  ]

  static override properties: PropertyDeclarations = {
    audience: { type: String, reflect: true },
    slots: { type: String },
    hasWords: { state: true }
  }

  declare audience: VisibilityAudience
  /** On a server-rendered page, `default` when it has words of its own; the Astro component sets it. */
  declare slots: string | undefined
  declare hasWords: boolean | undefined

  #stop: (() => void) | undefined

  override connectedCallback(): void {
    super.connectedCallback()
    // Whitespace alone is no words, so the default ones show.
    this.#stop = watchChildren(this, () => {
      this.hasWords = hasDefaultContent(this)
    })
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.#stop?.()
  }

  constructor() {
    super()
    this.audience = 'gm'
  }

  protected override render(): TemplateResult {
    const gm = this.audience !== 'shared'
    const words = gm ? 'GM only' : 'Shared'
    return html`${
      gm
        ? html`<svg part="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3 7h10v7H3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"></path></svg>`
        : nothing
    }<span part="label">${
      slotFilled(this.hasWords, this.slots, 'default') ? html`<slot>${words}</slot>` : words
    }</span>`
  }
}

define('st-visibility', StVisibility)
