// <st-sheet-columns>: the Sheet page's sections side by side, everything you
// play with in view at once, with no tabs inside the page. Each child is one
// column, a stack of its own, so a card that opens or folds moves only what is
// under it. The columns share the row while each has `--st-sheet-column`
// (17rem) of room and wrap onto the next row when they do not, down to one on
// a phone, in the order the site wrote them.
//
//   <st-sheet-columns>
//     <div>features, Experiences, gold</div>
//     <div>the loadout, the vault</div>
//     <div>weapons, armor, inventory</div>
//   </st-sheet-columns>
//
// Part `columns`.
import { css, html } from 'lit'
import type { CSSResultGroup, TemplateResult } from 'lit'
import { StElement, define } from './internal/element'
import { tokens } from './internal/styles'

export class StSheetColumns extends StElement {
  static override styles: CSSResultGroup = [
    tokens,
    css`
      :host {
        display: block;
        min-inline-size: 0;
      }
      .columns {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, var(--st-sheet-column, 17rem)), 1fr));
        gap: var(--_space-4);
        align-items: start;
      }
      ::slotted(:not([hidden])) {
        display: grid;
        align-content: start;
        gap: var(--_space-3);
        min-inline-size: 0;
      }
      ::slotted([hidden]) {
        display: none;
      }
    `
  ]

  protected override render(): TemplateResult {
    return html`<div class="columns" part="columns"><slot></slot></div>`
  }
}

define('st-sheet-columns', StSheetColumns)
