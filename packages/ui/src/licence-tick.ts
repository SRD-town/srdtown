// <st-licence-tick>: the box a maker ticks before their pack is listed for
// everyone: "I made this, or have the right to share it, under CC BY 4.0."
// `licence` names the licence (the words come from @kithtown/core's
// `licenceTickText`); the slot replaces the words for a site's own.
// Fires `st-tick` with `{ checked }` after a press; the site keeps the time
// (`LicenceTick.tickedAt`).
//
//   <st-licence-tick licence="CC BY 4.0"></st-licence-tick>
import { licenceTickText } from '@kithtown/core'
import { css, html } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, TemplateResult } from 'lit'
import { StElement, define, emit } from './internal/element'
import { tokens } from './internal/styles'
import { choice } from './internal/choice'

/** `st-tick`'s detail. */
export type StTickEvent = CustomEvent<{ readonly checked: boolean }>

export class StLicenceTick extends StElement {
  static override shadowRootOptions: ShadowRootInit = { mode: 'open', delegatesFocus: true }

  static override styles: CSSResultGroup = [
    tokens,
    choice,
    css`
      input {
        border-radius: calc(var(--_radius) / 2);
      }
    `
  ]

  static override properties: PropertyDeclarations = {
    licence: { type: String, reflect: true },
    checked: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true }
  }

  /** The licence the maker shares it under: `CC BY 4.0`. */
  declare licence: string | null | undefined
  declare checked: boolean
  declare disabled: boolean

  constructor() {
    super()
    this.licence = ''
    this.checked = false
    this.disabled = false
  }

  #press(event: Event): void {
    this.checked = (event.target as HTMLInputElement).checked
    emit(this, 'st-tick', { checked: this.checked })
  }

  protected override render(): TemplateResult {
    return html`<label part="control"
      ><input
        part="box"
        type="checkbox"
        .checked=${this.checked}
        ?checked=${this.checked}
        ?disabled=${this.disabled}
        @change=${(event: Event) => this.#press(event)}
      /><span class="words" part="label"><slot>${licenceTickText(this.licence ?? '')}</slot></span></label
    >`
  }
}

define('st-licence-tick', StLicenceTick)
