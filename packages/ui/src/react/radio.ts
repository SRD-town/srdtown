// <Radio>: <st-radio> for React. Props are the element's properties; see ../radio.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../radio'

export interface RadioProps {
  readonly value?: string | undefined
  readonly checked?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly native?: boolean | undefined
  /** Its name when it has no words. */
  readonly 'aria-label'?: string | undefined
  /** A radio outside a group: it checked itself. */
  readonly onInput?: ((event: Event) => void) | undefined
  readonly onChange?: ((event: Event) => void) | undefined
}

export const Radio: Wrapper<RadioProps> = wrap<RadioProps>('st-radio', {
  onInput: 'input',
  onChange: 'change'
})
