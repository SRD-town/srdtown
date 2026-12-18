// <Switch>: <st-switch> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../switch'

export type SwitchProps = {
  readonly checked?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly name?: string | undefined
  readonly value?: string | undefined
}

export const Switch: VueWrapper<SwitchProps> = wrapVue<SwitchProps>('StSwitch', 'st-switch', [
  'checked',
  'disabled',
  'name',
  'value'
])
