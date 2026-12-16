// <st-report-queue>: a site admin's queue of player-made packs: the reported
// ones, most reported first, each with its newest reasons and Hide or Dismiss,
// and the hidden ones with Show again. `queue` is the shape
// `@kithtown/worker/packs`'s `queue()` returns. The element only asks: it fires
// `st-moderate` with `{ id, action }` (`hide`, `dismiss` or `show`), and the
// site does the act and hands in the new queue.
//
//   <st-report-queue .queue=${await shelf.queue()} noun="pattern"></st-report-queue>
import { css, html, nothing } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, TemplateResult } from 'lit'
import { StElement, define, emit } from './internal/element'
import { tokens } from './internal/styles'
import './button'

/** One pack as the queue shows it. */
export interface ReportQueueItem {
  readonly id: string
  readonly name: string
  readonly madeBy: string
  readonly reportCount: number
  /** The newest reasons first. */
  readonly reasons: readonly string[]
  readonly hiddenAt: number | null
}

/** The queue: reported packs and hidden ones. */
export interface ReportQueueData {
  readonly reported: readonly ReportQueueItem[]
  readonly hidden: readonly ReportQueueItem[]
}

/** What an admin asks for one pack. */
export type ModerateAction = 'hide' | 'dismiss' | 'show'

/** `st-moderate`'s detail. */
export type StModerateEvent = CustomEvent<{ readonly id: string; readonly action: ModerateAction }>

export class StReportQueue extends StElement {
  static override styles: CSSResultGroup = [
    tokens,
    css`
      :host {
        display: grid;
        gap: var(--_space-4);
        color: var(--_ink);
        font: var(--_text-md) / 1.5 var(--_font-body);
      }
      h2 {
        margin: 0 0 var(--_space-2);
        font: 600 var(--_text-lg) / 1.3 var(--_font-display);
      }
      ul {
        display: grid;
        gap: var(--_space-2);
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li.pack {
        display: grid;
        gap: var(--_space-1);
        border: var(--_border) solid var(--_line);
        border-radius: var(--_radius);
        background: var(--_raised);
        padding: var(--_space-3);
      }
      .head {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: var(--_space-2);
      }
      .name {
        font-weight: 600;
      }
      .by,
      .count,
      .empty {
        color: var(--_ink-muted);
        font-size: var(--_text-sm);
      }
      .reasons {
        gap: var(--_space-1);
        padding-inline-start: var(--_space-3);
        border-inline-start: var(--_border) solid var(--_line-strong);
        font-size: var(--_text-sm);
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--_space-2);
      }
      p {
        margin: 0;
      }
    `
  ]

  static override properties: PropertyDeclarations = {
    queue: { type: Object },
    noun: { type: String },
    busy: { type: String }
  }

  declare queue: ReportQueueData | null | undefined
  /** What a pack is called on the site, for the empty lines: "pattern". Defaults to "pack". */
  declare noun: string | null | undefined
  /** The id of a pack whose act is under way: its buttons wait. */
  declare busy: string | undefined

  constructor() {
    super()
    this.queue = { reported: [], hidden: [] }
    this.noun = 'pack'
  }

  #ask(id: string, action: ModerateAction): void {
    if (this.busy === id) return
    emit(this, 'st-moderate', { id, action })
  }

  #item(item: ReportQueueItem, hidden: boolean): TemplateResult {
    const waiting = this.busy === item.id
    const reports = item.reportCount === 1 ? '1 report' : `${item.reportCount} reports`
    return html`<li class="pack" part="item">
      <div class="head">
        <span class="name">${item.name}</span><span class="by">by ${item.madeBy}</span>
        ${hidden ? nothing : html`<span class="count">${reports}</span>`}
      </div>
      ${
        item.reasons.length === 0
          ? nothing
          : html`<ul class="reasons" aria-label="Reasons">
            ${item.reasons.map(reason => html`<li>${reason}</li>`)}
          </ul>`
      }
      <div class="actions">
        ${
          hidden
            ? html`<st-button ?disabled=${waiting} @click=${() => this.#ask(item.id, 'show')}
              >Show again</st-button
            >`
            : html`<st-button variant="danger" ?disabled=${waiting} @click=${() => this.#ask(item.id, 'hide')}
                >Hide</st-button
              ><st-button ?disabled=${waiting} @click=${() => this.#ask(item.id, 'dismiss')}
                >Dismiss reports</st-button
              >`
        }
      </div>
    </li>`
  }

  protected override render(): TemplateResult {
    const { reported, hidden } = this.queue ?? { reported: [], hidden: [] }
    const noun = this.noun ?? 'pack'
    return html`<section part="reported" aria-labelledby="reported">
        <h2 id="reported">Reported</h2>
        ${
          reported.length === 0
            ? html`<p class="empty">No ${noun} is reported.</p>`
            : html`<ul>${reported.map(item => this.#item(item, false))}</ul>`
        }
      </section>
      <section part="hidden" aria-labelledby="hidden">
        <h2 id="hidden">Hidden</h2>
        ${
          hidden.length === 0
            ? html`<p class="empty">No ${noun} is hidden.</p>`
            : html`<ul>${hidden.map(item => this.#item(item, true))}</ul>`
        }
      </section>`
  }
}

define('st-report-queue', StReportQueue)
