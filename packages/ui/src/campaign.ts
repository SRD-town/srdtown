// <st-campaign>: the one layout every campaign page shares, on every site and
// for every role: its head, one row of tabs, the main column and a side rail.
// What differs by role is what the site puts in each slot, never the layout.
// The rail sits beside the main column on a wide screen and under it on a
// narrow one (a container query, so it follows the space it is given).
//
//   <st-campaign rail-label="Campaign side">
//     <st-campaign-head slot="head" heading="The Drowned Lantern">…</st-campaign-head>
//     <st-tab-list slot="tabs">…</st-tab-list>
//     <st-tab-panel>…</st-tab-panel>
//     <aside-content slot="rail">…</aside-content>
//   </st-campaign>
//
// The rail is an `<aside>` named by `rail-label`; it is left out when the slot
// is empty. Set `--st-campaign-rail` to change its width (20rem).
import { css, html } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, TemplateResult } from 'lit'
import { StElement, define, hasSlotted, watchChildren } from './internal/element'
import { tokens } from './internal/styles'

export class StCampaign extends StElement {
  static override styles: CSSResultGroup = [
    tokens,
    css`
      :host {
        display: block;
        container-type: inline-size;
        color: var(--_ink);
        font: var(--_text-md) / 1.45 var(--_font-body);
      }
      .page {
        display: grid;
        gap: var(--_space-4);
      }
      .body {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        align-items: start;
        gap: var(--_space-5);
      }
      main,
      aside {
        display: grid;
        align-content: start;
        gap: var(--_space-4);
        min-inline-size: 0;
      }
      @container (min-width: 56rem) {
        .body.has-rail {
          grid-template-columns: minmax(0, 1fr) var(--st-campaign-rail, 20rem);
        }
      }
      [hidden] {
        display: none;
      }
    `
  ]

  static override properties: PropertyDeclarations = {
    railLabel: { type: String, attribute: 'rail-label' },
    hasRail: { state: true }
  }

  /** What a screen reader calls the rail, in the site's words. */
  declare railLabel: string
  declare hasRail: boolean

  constructor() {
    super()
    this.railLabel = 'Campaign side'
    // Shown until the client finds none, so a server-rendered page keeps its rail.
    this.hasRail = true
  }

  #stop: (() => void) | undefined

  override connectedCallback(): void {
    super.connectedCallback()
    this.#stop = watchChildren(this, () => {
      this.hasRail = hasSlotted(this, 'rail')
    })
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.#stop?.()
  }

  protected override render(): TemplateResult {
    return html`<div class="page" part="page">
      <div part="head"><slot name="head"></slot></div>
      <div part="tabs"><slot name="tabs"></slot></div>
      <div class="body ${this.hasRail ? 'has-rail' : ''}" part="body">
        <main part="main"><slot></slot></main>
        <aside part="rail" aria-label=${this.railLabel} ?hidden=${!this.hasRail}><slot name="rail"></slot></aside>
      </div>
    </div>`
  }
}

define('st-campaign', StCampaign)
