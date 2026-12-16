// <st-managed-panel>: a table managed on Kith, shown on a game site's table
// page: its name (linking to it on Kith), when it next plays, a line of facts
// (who is in, a note), and the buttons that answer for the signed-in player.
// The site fills it from KithGateway (`managedTable` in @kithtown/client) and
// leaves it out when Kith can't be reached, so the table plays on without it.
//
//   <st-managed-panel heading="The Hollow Crown" href="https://kith.town/table/campaign/42"
//       when="Thursday 18 Dec, 7pm" datetime="2026-12-18T19:00:00Z">
//     <st-status slot="status" tone="success">You're in</st-status>
//     4 in, 1 maybe.
//     <st-button slot="actions">In</st-button>
//   </st-managed-panel>
//
// With no `when` it says nothing is scheduled.
import { css, html, nothing } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, TemplateResult } from 'lit'
import { StElement, define, hasDefaultContent, hasSlotted, watchChildren } from './internal/element'
import { relFor } from './internal/rel'
import { tokens } from './internal/styles'

export class StManagedPanel extends StElement {
  static override styles: CSSResultGroup = [
    tokens,
    css`
      :host {
        display: block;
        border: var(--_border) solid var(--_line);
        border-radius: var(--_radius-lg);
        background: var(--_raised);
        color: var(--_ink);
        font: var(--_text-md) / 1.45 var(--_font-body);
      }
      section {
        display: grid;
        gap: var(--_space-3);
        padding: var(--_space-4);
      }
      header {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: var(--_space-1) var(--_space-3);
      }
      h2 {
        margin: 0;
        font: 700 var(--_text-md) / 1.3 var(--_font-display);
      }
      h2 a {
        color: inherit;
        text-underline-offset: 0.15em;
      }
      h2 a:focus-visible {
        outline: 2px solid var(--_focus);
        outline-offset: 2px;
      }
      .source {
        margin-inline-start: auto;
        color: var(--_ink-muted);
        font-size: var(--_text-sm);
      }
      p {
        margin: 0;
      }
      .when {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--_space-1) var(--_space-3);
      }
      .detail {
        color: var(--_ink-muted);
        font-size: var(--_text-sm);
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--_space-2);
      }
      [hidden] {
        display: none;
      }
    `
  ]

  static override properties: PropertyDeclarations = {
    heading: { type: String },
    href: { type: String },
    target: { type: String },
    when: { type: String },
    datetime: { type: String },
    hasDetail: { state: true },
    hasActions: { state: true }
  }

  /** The table's name on Kith. */
  declare heading: string
  /** The table on Kith. */
  declare href: string | undefined
  /** The link's target, such as `_blank`. */
  declare target: string | undefined
  /** When it next plays, as the site words it. Unset, nothing is scheduled. */
  declare when: string | undefined
  /** The same moment as a machine-readable date, for `<time datetime>`. */
  declare datetime: string | undefined
  declare hasDetail: boolean
  declare hasActions: boolean

  constructor() {
    super()
    this.heading = ''
    // Shown until the client finds none, so a server-rendered panel shows them.
    this.hasDetail = true
    this.hasActions = true
  }

  #stop: (() => void) | undefined

  override connectedCallback(): void {
    super.connectedCallback()
    this.#stop = watchChildren(this, () => {
      this.hasDetail = hasDefaultContent(this)
      this.hasActions = hasSlotted(this, 'actions')
    })
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.#stop?.()
  }

  protected override render(): TemplateResult {
    // A cleared attribute reads as null, so test for a value, not for undefined.
    const name = !this.href
      ? this.heading
      : html`<a
            part="link"
            href=${this.href}
            target=${this.target || nothing}
            rel=${relFor(undefined, this.target || undefined) ?? nothing}
            >${this.heading}</a
          >`
    return html`<section part="panel">
      <header>
        <h2 part="heading">${name}</h2>
        <span class="source" part="source">Kith.town</span>
      </header>
      <p class="when" part="when">
        ${
          this.when
            ? html`Next: <time datetime=${this.datetime || nothing}>${this.when}</time>`
            : 'Nothing scheduled yet.'
        }<slot name="status"></slot>
      </p>
      <p class="detail" part="detail" ?hidden=${!this.hasDetail}><slot></slot></p>
      <div class="actions" part="actions" ?hidden=${!this.hasActions}><slot name="actions"></slot></div>
    </section>`
  }
}

define('st-managed-panel', StManagedPanel)
