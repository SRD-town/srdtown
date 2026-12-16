// <st-feed>: what has happened at the table, one line per child: rolls,
// answers, the GM's alerts. The site writes the lines (its own markup, its own
// order, newest first or last); the feed rules them apart, scrolls with its
// region, and is a live log, so a screen reader hears each new line once.
// `label` names it ("Feed"); the `empty` slot shows while it has no lines.
//
//   <st-feed label="Feed">
//     <p>Ash rolled Strength: 14, a success.</p>
//     <p slot="empty">Nothing yet.</p>
//   </st-feed>
//
// Parts: `lines`, `empty`. `--st-feed-rule` colours the rules between lines.
import { css, html } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, TemplateResult } from 'lit'
import { StElement, define, hasDefaultContent, slotFilled, watchChildren } from './internal/element'
import { tokens } from './internal/styles'

export class StFeed extends StElement {
  static override styles: CSSResultGroup = [
    tokens,
    css`
      :host {
        display: block;
        min-inline-size: 0;
      }
      /* A rule above every line, the first one's clipped away (the empty
         words may follow the lines, so :last-child can't tell the last line). */
      [part='lines'] {
        display: grid;
        margin-block-start: calc(-1 * var(--_border));
        clip-path: inset(var(--_border) 0 0 0);
      }
      [part='lines'] ::slotted(*) {
        margin: 0;
        padding-block: var(--_space-2);
        border-block-start: var(--_border) solid var(--st-feed-rule, var(--_line));
      }
      [part='empty'] {
        color: var(--_ink-muted);
      }
      [hidden] {
        display: none !important;
      }
    `
  ]

  static override properties: PropertyDeclarations = {
    label: { type: String },
    slots: { type: String },
    filled: { state: true }
  }

  /** Its name for a screen reader. */
  declare label: string | undefined
  /** Server-rendered: the slots that have content, space-separated (the Astro wrapper writes it). */
  declare slots: string | undefined
  declare filled: boolean | undefined
  #stop: (() => void) | undefined

  override connectedCallback(): void {
    super.connectedCallback()
    this.#stop = watchChildren(this, () => {
      this.filled = hasDefaultContent(this)
    })
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.#stop?.()
  }

  protected override render(): TemplateResult {
    // Before the client knows, `slots` says whether it was given lines.
    const filled = slotFilled(this.filled, this.slots, 'default')
    return html`<div part="lines" role="log" aria-live="polite" aria-label=${this.label ?? ''}>
        <slot></slot>
      </div>
      <div part="empty" ?hidden=${filled}><slot name="empty"></slot></div>`
  }
}

define('st-feed', StFeed)

declare global {
  interface HTMLElementTagNameMap {
    'st-feed': StFeed
  }
}
