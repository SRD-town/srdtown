// <st-campaign-card>: one campaign as a card, the whole card a link to it.
// Its art (or a wash of the brand colour), its crest, its name, a line about
// it, the game it plays, and at its foot when it meets next or how many seats
// are open, with Kith.town's mark. Kith.town's front page drifts these across
// the screen, and anybody can embed one on their own site.
//
//   <st-campaign-card .campaign=${campaign}></st-campaign-card>
//   <st-campaign-card campaign='{"name":"The Salt Road", …}'></st-campaign-card>
//
// It renders only what it is handed: it never fetches, so a site that shows
// one calls nobody unless it chose to. `campaign` is Kith's public directory
// shape (`/api/v1/directory/campaigns`), which names no people, so the card
// names none either.
//
// `variant` is `public` (the default, this card) or `member`, which also shows
// the `member` slot under the words: a site's own details for the people on
// the table. The words are the site's (`open-label`, `next-label`, …).
import { css, html, nothing, svg } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, TemplateResult } from 'lit'
import { StElement, define } from './internal/element'
import { relFor } from './internal/rel'
import { tokens } from './internal/styles'
import { KITHTOWN_STAMP_MARK, KITHTOWN_STAMP_MARK_VIEWBOX } from './internal/kithtown-stamp-art'

/** One campaign, as Kith.town shows it to anybody: its public directory entry. */
export interface CampaignCardData {
  readonly slug: string
  readonly name: string
  /** RUNNING, or FORMING (still finding its table). */
  readonly state: 'RUNNING' | 'FORMING'
  /** Takes signups right now. */
  readonly open: boolean
  /** The game it plays: "Daggerheart". */
  readonly system: string | null
  readonly tagline: string | null
  /** The pitch as plain text, shown when there is no tagline. */
  readonly description?: string | null | undefined
  /** Where the card links: the campaign's page. */
  readonly url: string
  /** The art across its top. */
  readonly imageUrl: string | null
  /** The crest, worn over the art. */
  readonly logoUrl: string | null
  /** Unix seconds of its next session, if one is on the calendar. */
  readonly next: number | null
  readonly players: number
  readonly capacity: number | null
}

export type CampaignCardVariant = 'public' | 'member'

/** Seats drawn as squares up to this many; a bigger table gets the count alone. */
const MOST_SQUARES = 12

export class StCampaignCard extends StElement {
  static override styles: CSSResultGroup = [
    tokens,
    css`
      :host {
        display: block;
        color: var(--_ink);
        font: var(--_text-sm) / 1.45 var(--_font-body);
      }
      a {
        display: flex;
        flex-direction: column;
        block-size: 100%;
        border: var(--_border) solid var(--_line);
        border-radius: var(--_radius-lg);
        background: var(--_raised);
        color: inherit;
        text-decoration: none;
        overflow: hidden;
        transition: border-color var(--_motion);
      }
      a:hover {
        border-color: var(--_line-strong);
      }
      a:focus-visible {
        outline: 2px solid var(--_focus);
        outline-offset: 2px;
      }
      .art {
        position: relative;
        block-size: 92px;
        flex: none;
        background: linear-gradient(
          135deg,
          var(--_sunken),
          color-mix(in srgb, var(--_brand) 55%, var(--_sunken))
        );
        background-size: cover;
        background-position: center;
      }
      .state {
        position: absolute;
        inset-block-start: var(--_space-2);
        inset-inline-end: var(--_space-2);
        border-radius: 999px;
        padding: 0 0.7em;
        background: color-mix(in srgb, var(--_sunken) 80%, transparent);
        font-weight: 700;
        line-height: 1.6;
      }
      .state.open {
        background: var(--_brand);
        color: var(--_on-brand);
      }
      .crest {
        position: absolute;
        inset-inline-start: var(--_space-4);
        inset-block-end: -18px;
        display: grid;
        place-items: center;
        inline-size: 40px;
        block-size: 40px;
        border: 2px solid var(--_raised);
        border-radius: 50%;
        background: var(--_sunken);
        color: var(--_brand);
        font: 800 var(--_text-md) / 1 var(--_font-display);
        overflow: hidden;
      }
      .crest img {
        inline-size: 100%;
        block-size: 100%;
        object-fit: cover;
      }
      .words {
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: var(--_space-1);
        padding: calc(var(--_space-5) + 2px) var(--_space-4) var(--_space-3);
      }
      h3 {
        margin: 0;
        font: 700 var(--_text-lg) / 1.15 var(--_font-display);
        letter-spacing: -0.02em;
        overflow-wrap: anywhere;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .line {
        margin: 0;
        color: var(--_ink-muted);
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .system {
        align-self: flex-start;
        margin-block-start: var(--_space-1);
        border: var(--_border) solid var(--_brand);
        border-radius: var(--_radius);
        padding: 0 0.5em;
        font-weight: 600;
        line-height: 1.6;
      }
      footer {
        display: flex;
        align-items: center;
        gap: var(--_space-2);
        border-block-start: var(--_border) solid var(--_line);
        padding: var(--_space-2) var(--_space-4);
        font-variant-numeric: tabular-nums;
      }
      .seats {
        display: flex;
        gap: 3px;
      }
      .seats i {
        inline-size: 9px;
        block-size: 9px;
        border-radius: 2px;
        background: var(--_success);
      }
      .seats i.empty {
        background: none;
        box-shadow: inset 0 0 0 1px var(--_line-strong);
      }
      .by {
        display: flex;
        align-items: center;
        gap: 0.35em;
        margin-inline-start: auto;
        color: var(--_ink-muted);
        white-space: nowrap;
      }
      .by svg {
        inline-size: 1.15em;
        block-size: 1.15em;
      }
      .member {
        padding: 0 var(--_space-4) var(--_space-3);
      }
    `
  ]

  static override properties: PropertyDeclarations = {
    campaign: { type: Object },
    variant: { type: String, reflect: true },
    href: { type: String },
    target: { type: String },
    openLabel: { type: String, attribute: 'open-label' },
    runningLabel: { type: String, attribute: 'running-label' },
    formingLabel: { type: String, attribute: 'forming-label' },
    nextLabel: { type: String, attribute: 'next-label' },
    seatLabel: { type: String, attribute: 'seat-label' },
    seatsLabel: { type: String, attribute: 'seats-label' },
    fullLabel: { type: String, attribute: 'full-label' },
    byLabel: { type: String, attribute: 'by-label' }
  }

  /** The campaign, as Kith's public directory gives it. Without one the card draws nothing. */
  declare campaign: CampaignCardData | undefined
  declare variant: CampaignCardVariant
  /** Where the card links, when not the campaign's own `url`. */
  declare href: string | undefined
  /** Where the link opens: `_blank` from an embed, so a click leaves the frame. */
  declare target: string | undefined
  /** The tag on a campaign taking signups. */
  declare openLabel: string
  /** The tag on a running one. */
  declare runningLabel: string
  /** The tag on one still forming that takes no signups right now. */
  declare formingLabel: string
  /** Before the date of its next session. */
  declare nextLabel: string
  /** After a count of one open seat, and of several. */
  declare seatLabel: string
  declare seatsLabel: string
  /** A campaign signing up with no seat left. */
  declare fullLabel: string
  /** Beside the Kith.town mark at its foot. */
  declare byLabel: string

  constructor() {
    super()
    this.variant = 'public'
    this.openLabel = 'Signing up'
    this.runningLabel = 'Running'
    this.formingLabel = 'Starting soon'
    this.nextLabel = 'Next game'
    this.seatLabel = 'seat open'
    this.seatsLabel = 'seats open'
    this.fullLabel = 'Table full'
    this.byLabel = 'kith.town'
  }

  protected override render(): TemplateResult | typeof nothing {
    const game = this.campaign
    if (!game) return nothing
    const line = game.tagline ?? game.description ?? null
    const image = safeUrl(game.imageUrl)
    const art = image ? `background-image: url("${cssString(image)}")` : ''
    return html`<a
      part="card"
      href=${safeUrl(this.href ?? game.url) ?? nothing}
      target=${this.target ?? nothing}
      rel=${relFor(undefined, this.target) ?? nothing}
    >
      <div class="art" part="art" style=${art}>
        <span class=${game.open ? 'state open' : 'state'} part="state"
          >${game.open ? this.openLabel : game.state === 'FORMING' ? this.formingLabel : this.runningLabel}</span
        >
        <span class="crest" part="crest" aria-hidden="true"
          >${game.logoUrl ? html`<img src=${safeUrl(game.logoUrl) ?? nothing} alt="" />` : initial(game.name)}</span
        >
      </div>
      <div class="words" part="words">
        <h3 part="name">${game.name}</h3>
        ${line ? html`<p class="line" part="line">${line}</p>` : nothing}
        ${game.system ? html`<span class="system" part="system">${game.system}</span>` : nothing}
      </div>
      ${
        this.variant === 'member'
          ? html`<div class="member" part="member"><slot name="member"></slot></div>`
          : nothing
      }
      <footer part="foot">${this.#foot(game)}${this.#by()}</footer>
    </a>`
  }

  /** Signing up: the seats. Otherwise: when it meets next, if it is on the calendar. */
  #foot(game: CampaignCardData): TemplateResult | typeof nothing {
    if (game.open && game.capacity !== null) {
      const left = Math.max(0, game.capacity - game.players)
      const words =
        left === 0 ? this.fullLabel : `${left} ${left === 1 ? this.seatLabel : this.seatsLabel}`
      const squares =
        game.capacity <= MOST_SQUARES
          ? html`<span class="seats" part="seats" aria-hidden="true"
              >${Array.from(
                { length: game.capacity },
                (_, i) => html`<i class=${i < game.players ? '' : 'empty'}></i>`
              )}</span
            >`
          : nothing
      return html`${squares}<span>${words}</span>`
    }
    if (game.next !== null) {
      return html`<span part="next">${this.nextLabel} ${day(game.next)}</span>`
    }
    return nothing
  }

  #by(): TemplateResult {
    return html`<span class="by" part="by"
      >${svg`<svg viewBox=${KITHTOWN_STAMP_MARK_VIEWBOX} fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d=${KITHTOWN_STAMP_MARK}></path></svg>`}${this.byLabel}</span
    >`
  }
}

/** A web address (https, http or relative) as it is, or none: never `javascript:` or the like. */
function safeUrl(url: string | null): string | undefined {
  if (!url) return undefined
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url.trim())?.[1]?.toLowerCase()
  return scheme === undefined || scheme === 'https' || scheme === 'http' ? url : undefined
}

/** A URL as it is, with only what could end the CSS string it sits in escaped. */
function cssString(url: string): string {
  return url.replace(/[\\"\n\r\f]/g, ch => `\\${ch.charCodeAt(0).toString(16)} `)
}

/** The first letter of the name, for a crest with no picture. */
function initial(name: string): string {
  return [...name.trim()][0]?.toUpperCase() ?? ''
}

/** "Thu, Dec 18", in the reader's own language and time zone. */
function day(seconds: number): string {
  return new Date(seconds * 1000).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  })
}

define('st-campaign-card', StCampaignCard)
