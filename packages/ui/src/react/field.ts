// <Field>: <st-field> for React. Props are the element's properties; see ../field.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { FieldType } from '../field'
import '../field'

export type { FieldType } from '../field'

export interface FieldProps {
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
  readonly onInput?: ((event: Event) => void) | undefined
  readonly onChange?: ((event: Event) => void) | undefined
}

export const Field: Wrapper<FieldProps> = wrap<FieldProps>('st-field', {
  onInput: 'input',
  onChange: 'change'
})
