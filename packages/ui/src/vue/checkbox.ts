// <Checkbox>: <st-checkbox> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../checkbox'

export type CheckboxProps = {
  readonly checked?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly name?: string | undefined
  readonly value?: string | undefined
  readonly required?: boolean | undefined
  readonly native?: boolean | undefined
  /** Its name when it has no words. */
  readonly 'aria-label'?: string | undefined
}

export const Checkbox: VueWrapper<CheckboxProps> = wrapVue<CheckboxProps>(
  'StCheckbox',
  'st-checkbox',
  ['checked', 'disabled', 'name', 'value', 'required', 'native', 'aria-label']
)
