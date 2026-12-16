// <st-pack-editor>: the shell every pack editor shares, whatever the game.
// Its name in `heading`, the pack's own fields in `meta` (name, author,
// licence), the game's sections in the main slot, the licence tick in
// `licence`, and `actions` (Save, Share) at the foot. `status` says where the
// work stands (`saved`, `unsaved`, `saving`); `refusals` lists why it cannot
// be listed for everyone yet (@kithtown/core's `PACK_REFUSALS`), shown above
// the tick. Holds no data: the site's own fields do.
//
//   <st-pack-editor status="unsaved" .refusals=${['Give it a name']}>
//     <h1 slot="heading">Lantern Wardens</h1>
//     <fieldset slot="meta">…</fieldset>
//     <section>Playbooks…</section>
//     <st-licence-tick slot="licence" licence="CC BY 4.0"></st-licence-tick>
//     <st-button slot="actions" variant="primary">Save</st-button>
//   </st-pack-editor>
import { css, html, nothing } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, TemplateResult } from 'lit'
import { StElement, define } from './internal/element'
import { tokens } from './internal/styles'

/** Where a pack's edits stand. */
export type PackEditorStatus = 'saved' | 'unsaved' | 'saving'

const STATUS_WORDS: Readonly<Record<PackEditorStatus, string>> = {
  saved: 'Saved',
  unsaved: 'Unsaved changes',
  saving: 'Saving…'
}

export class StPackEditor extends StElement {
  static override styles: CSSResultGroup = [
    tokens,
    css`
      :host {
        display: grid;
        gap: var(--_space-4);
        color: var(--_ink);
        font: var(--_text-md) / 1.5 var(--_font-body);
      }
      header {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: var(--_space-2);
      }
      .status {
        color: var(--_ink-muted);
        font-size: var(--_text-sm);
      }
      :host([status='unsaved']) .status {
        color: var(--_warning);
      }
      .sections {
        display: grid;
        gap: var(--_space-4);
      }
      footer {
        display: grid;
        gap: var(--_space-3);
        border-block-start: var(--_border) solid var(--_line);
        padding-block-start: var(--_space-3);
      }
      ul {
        margin: 0;
        padding-inline-start: 1.2em;
        color: var(--_ink-muted);
        font-size: var(--_text-sm);
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--_space-2);
      }
    `
  ]

  static override properties: PropertyDeclarations = {
    status: { type: String, reflect: true },
    refusals: { type: Array }
  }

  declare status: PackEditorStatus | null | undefined
  /** Why it cannot be listed for everyone yet, in the maker's words; empty when it can. */
  declare refusals: readonly string[] | null | undefined

  constructor() {
    super()
    this.refusals = []
  }

  protected override render(): TemplateResult {
    return html`<header part="head">
        <slot name="heading"></slot>
        ${
          this.status == null || !(this.status in STATUS_WORDS)
            ? nothing
            : html`<span class="status" part="status" role="status">${STATUS_WORDS[this.status]}</span>`
        }
      </header>
      <div part="meta"><slot name="meta"></slot></div>
      <div class="sections" part="sections"><slot></slot></div>
      <footer part="foot">
        ${
          (this.refusals ?? []).length === 0
            ? nothing
            : html`<ul part="refusals" aria-label="Before it can be listed">
              ${(this.refusals ?? []).map(refusal => html`<li>${refusal}</li>`)}
            </ul>`
        }
        <slot name="licence"></slot>
        <div class="actions" part="actions"><slot name="actions"></slot></div>
      </footer>`
  }
}

define('st-pack-editor', StPackEditor)
