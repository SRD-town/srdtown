// <Select>: <st-select> for React. Props are the element's properties; see ../select.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { SelectOption } from '../select'
import '../select'

export type { SelectOption } from '../select'

export interface SelectProps {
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
  readonly onChange?: ((event: Event) => void) | undefined
}

export const Select: Wrapper<SelectProps> = wrap<SelectProps>('st-select', {
  onChange: 'change'
})
