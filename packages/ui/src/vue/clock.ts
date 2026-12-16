// <Clock>: <st-clock> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../clock'

export type ClockProps = {
  readonly value?: number
  readonly segments?: number
  readonly label?: string
  readonly valueText?: string
  readonly editable?: boolean
}

export const Clock: VueWrapper<ClockProps> = wrapVue<ClockProps>('StClock', 'st-clock', [
  'value',
  'segments',
  'label',
  'valueText',
  'editable'
])
