// <RadioGroup>: <st-radio-group> for React. Props are the element's properties; see ../radio-group.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../radio-group'

export interface RadioGroupProps {
  readonly name?: string | undefined
  readonly value?: string | undefined
  readonly label?: string | undefined
  readonly required?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly inline?: boolean | undefined
  readonly 'aria-label'?: string | undefined
  readonly onInput?: ((event: Event) => void) | undefined
  readonly onChange?: ((event: Event) => void) | undefined
}

export const RadioGroup: Wrapper<RadioGroupProps> = wrap<RadioGroupProps>('st-radio-group', {
  onInput: 'input',
  onChange: 'change'
})
