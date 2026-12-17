// <st-page>: the page shell. A header slot, the main column and a footer slot,
// on the ground colour and the theme's texture. The column is `width` wide and
// centred; the header and footer span the page. At `page` width the column is
// the site's frame (--st-frame inside --st-gutter), the same as st-footer's, so
// a header laid out on frame.css lines up with both.
import { css, html } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, TemplateResult } from 'lit'
import { StElement, define } from './internal/element'
import { tokens } from './internal/styles'

/** The main column's width: `prose` (42rem), `page` (the site's frame, `--st-frame`, 72rem unless set; the default) or `full`. */
export type PageWidth = 'prose' | 'page' | 'full'

export class StPage extends StElement {
  static override styles: CSSResultGroup = [
    tokens,
    css`
      :host {
        display: flex;
        flex-direction: column;
        min-block-size: 100dvh;
        background: var(--_ground) var(--_texture);
        color: var(--_ink);
        font: var(--_text-md) / 1.55 var(--_font-body);
      }
      main {
        flex: 1;
        inline-size: min(100% - 2 * var(--_gutter), var(--_width, var(--_frame)));
        margin-inline: auto;
        padding-block: var(--_space-5) var(--_space-6);
      }
      :host([width='prose']) {
        --_width: 42rem;
      }
      :host([width='full']) main {
        inline-size: 100%;
        padding-inline: var(--_gutter);
      }
    `
  ]

  static override properties: PropertyDeclarations = {
    width: { type: String, reflect: true }
  }

  declare width: PageWidth

  constructor() {
    super()
    this.width = 'page'
  }

  protected override render(): TemplateResult {
    return html`<slot name="header"></slot>
      <main part="main"><slot></slot></main>
      <slot name="footer"></slot>`
  }
}

define('st-page', StPage)
