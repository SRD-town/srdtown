// <Clock>: <st-clock> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../clock'

export type ClockProps = {
  readonly value?: number | undefined
  readonly segments?: number | undefined
  readonly label?: string | undefined
  readonly valueText?: string | undefined
  readonly editable?: boolean | undefined
}

export const Clock: VueWrapper<ClockProps> = wrapVue<ClockProps>('StClock', 'st-clock', [
  'value',
  'segments',
  'label',
  'valueText',
  'editable'
])
