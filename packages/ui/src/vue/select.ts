// <Select>: <st-select> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { SelectOption } from '../select'
import '../select'

export type SelectProps = {
  readonly label?: string
  readonly name?: string
  readonly value?: string
  readonly options?: readonly SelectOption[]
  readonly placeholder?: string
  readonly hint?: string
  readonly error?: string
  readonly required?: boolean
  readonly disabled?: boolean
  readonly native?: boolean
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
