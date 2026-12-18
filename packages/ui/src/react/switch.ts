// <Switch>: <st-switch> for React. Props are the element's properties; see ../switch.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../switch'

export interface SwitchProps {
  readonly checked?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly name?: string | undefined
  readonly value?: string | undefined
  readonly onChange?: ((event: Event) => void) | undefined
}

export const Switch: Wrapper<SwitchProps> = wrap<SwitchProps>('st-switch', {
  onChange: 'change'
})
