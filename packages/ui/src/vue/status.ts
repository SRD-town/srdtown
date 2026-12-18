// <Status>: <st-status> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { StatusTone } from '../status'
import '../status'

export type StatusProps = {
  readonly tone?: StatusTone | undefined
}

export const Status: VueWrapper<StatusProps> = wrapVue<StatusProps>('StStatus', 'st-status', [
  'tone'
])
