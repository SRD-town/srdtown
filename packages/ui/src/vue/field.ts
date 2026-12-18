// <Field>: <st-field> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { FieldType } from '../field'
import '../field'

export type FieldProps = {
  readonly label?: string | undefined
  readonly name?: string | undefined
  readonly value?: string | undefined
  readonly type?: FieldType | undefined
  readonly placeholder?: string | undefined
  readonly hint?: string | undefined
  readonly error?: string | undefined
  readonly required?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly multiline?: boolean | undefined
  readonly autocomplete?: string | undefined
  readonly native?: boolean | undefined
}

export const Field: VueWrapper<FieldProps> = wrapVue<FieldProps>('StField', 'st-field', [
  'label',
  'name',
  'value',
  'type',
  'placeholder',
  'hint',
  'error',
  'required',
  'disabled',
  'multiline',
  'autocomplete',
  'native'
])
