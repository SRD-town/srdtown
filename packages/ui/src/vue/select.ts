// <Select>: <st-select> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { SelectOption } from '../select'
import '../select'

export type SelectProps = {
  readonly label?: string | undefined
  readonly name?: string | undefined
  readonly value?: string | undefined
  readonly options?: readonly SelectOption[] | undefined
  readonly placeholder?: string | undefined
  readonly hint?: string | undefined
  readonly error?: string | undefined
  readonly required?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly native?: boolean | undefined
}

export const Select: VueWrapper<SelectProps> = wrapVue<SelectProps>('StSelect', 'st-select', [
  'label',
  'name',
  'value',
  'options',
  'placeholder',
  'hint',
  'error',
  'required',
  'disabled',
  'native'
])
