// <Select>: <st-select> for React. Props are the element's properties; see ../select.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { SelectOption } from '../select'
import '../select'

export type { SelectOption } from '../select'

export interface SelectProps {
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
  readonly onChange?: (event: Event) => void
}

export const Select: Wrapper<SelectProps> = wrap<SelectProps>('st-select', {
  onChange: 'change'
})
