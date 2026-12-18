// <Checkbox>: <st-checkbox> for React. Props are the element's properties; see ../checkbox.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../checkbox'

export interface CheckboxProps {
  readonly checked?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly name?: string | undefined
  readonly value?: string | undefined
  readonly required?: boolean | undefined
  readonly native?: boolean | undefined
  /** Its name when it has no words. */
  readonly 'aria-label'?: string | undefined
  readonly onInput?: ((event: Event) => void) | undefined
  readonly onChange?: ((event: Event) => void) | undefined
}

export const Checkbox: Wrapper<CheckboxProps> = wrap<CheckboxProps>('st-checkbox', {
  onInput: 'input',
  onChange: 'change'
})
