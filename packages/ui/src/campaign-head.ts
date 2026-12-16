// <st-campaign-head>: the top of a campaign page. Its name, the reader's place
// in it as a chip ("You run this", "You play Rook"), a line under the name, a
// row of facts, and the actions: for the person running it, "View as a
// player" and the one main action (Mediate, Run session); for a player, their
// own (Play, Your sheet). The site decides which actions a role gets.
//
//   <st-campaign-head heading="The Drowned Lantern">
//     <a slot="back" href="/campaigns/" aria-label="All campaigns">‹</a>
//     <span slot="chip">You run this</span>
//     A drowned city, a lighthouse that burns memories.
//     <span slot="meta">Level 5 · Tier 2</span>
//     <st-button slot="actions">View as a player</st-button>
//     <st-button slot="actions" variant="primary">Run session</st-button>
//   </st-campaign-head>
//
// The actions wrap under the name on a narrow screen.
import { css, html } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, TemplateResult } from 'lit'
import {
  StElement,
  define,
  slotFilled,
  hasDefaultContent,
  hasSlotted,
  watchChildren
} from './internal/element'
import { tokens } from './internal/styles'

export class StCampaignHead extends StElement {
  static override styles: CSSResultGroup = [
    tokens,
    css`
      :host {
        display: block;
        color: var(--_ink);
        font: var(--_text-md) / 1.45 var(--_font-body);
      }
      header {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: var(--_space-3) var(--_space-4);
      }
      .back {
        align-self: center;
      }
      .words {
        display: grid;
        gap: var(--_space-1);
        flex: 1 1 18rem;
        min-inline-size: 0;
      }
      .title {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--_space-2) var(--_space-3);
      }
      h1 {
        margin: 0;
        font: 800 var(--_text-xl) / 1.15 var(--_font-display);
        overflow-wrap: anywhere;
      }
      [part='chip'] {
        display: inline-flex;
        align-items: center;
        border: var(--_border) solid var(--_line);
        border-radius: 999px;
        padding: 0.15em 0.7em;
        color: var(--_ink-muted);
        font: 600 var(--_text-sm) / 1.3 var(--_font-body);
        white-space: nowrap;
      }
      .pitch {
        margin: 0;
        color: var(--_ink-muted);
      }
      .meta {
        display: flex;
        flex-wrap: wrap;
        gap: var(--_space-1) var(--_space-3);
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
    slots: { type: String },
    heading: { type: String },
    hasBack: { state: true },
    hasChip: { state: true },
    hasPitch: { state: true },
    hasMeta: { state: true },
    hasActions: { state: true }
  }

  /** The campaign's name. */
  declare heading: string
  declare hasBack: boolean | undefined
  declare hasChip: boolean | undefined
  declare hasPitch: boolean | undefined
  declare hasMeta: boolean | undefined
  declare hasActions: boolean | undefined

  constructor() {
    super()
    this.heading = ''
  }

  /** On a server-rendered page, the slots it fills (`default` for the unnamed one); the Astro component sets it. */
  declare slots: string | undefined

  #stop: (() => void) | undefined

  override connectedCallback(): void {
    super.connectedCallback()
    this.#stop = watchChildren(this, () => {
      this.hasBack = hasSlotted(this, 'back')
      this.hasChip = hasSlotted(this, 'chip')
      this.hasPitch = hasDefaultContent(this)
      this.hasMeta = hasSlotted(this, 'meta')
      this.hasActions = hasSlotted(this, 'actions')
    })
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.#stop?.()
  }

  protected override render(): TemplateResult {
    return html`<header part="head">
      <div class="back" part="back" ?hidden=${!slotFilled(this.hasBack, this.slots, 'back')}><slot name="back"></slot></div>
      <div class="words">
        <div class="title">
          <h1 part="heading">${this.heading}</h1>
          <span part="chip" ?hidden=${!slotFilled(this.hasChip, this.slots, 'chip')}><slot name="chip"></slot></span>
        </div>
        <p class="pitch" part="pitch" ?hidden=${!slotFilled(this.hasPitch, this.slots, 'default')}><slot></slot></p>
        <div class="meta" part="meta" ?hidden=${!slotFilled(this.hasMeta, this.slots, 'meta')}><slot name="meta"></slot></div>
      </div>
      <div class="actions" part="actions" ?hidden=${!slotFilled(this.hasActions, this.slots, 'actions')}><slot name="actions"></slot></div>
    </header>`
  }
}

define('st-campaign-head', StCampaignHead)
