// <RadioGroup>: <st-radio-group> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../radio-group'

export type RadioGroupProps = {
  readonly name?: string | undefined
  readonly value?: string | undefined
  readonly label?: string | undefined
  readonly required?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly inline?: boolean | undefined
  readonly 'aria-label'?: string | undefined
}

export const RadioGroup: VueWrapper<RadioGroupProps> = wrapVue<RadioGroupProps>(
  'StRadioGroup',
  'st-radio-group',
  ['name', 'value', 'label', 'required', 'disabled', 'inline', 'aria-label']
)
