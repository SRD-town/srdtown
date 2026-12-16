// <Track>: <st-track> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { TrackShape } from '../track'
import '../track'

export type TrackProps = {
  readonly value?: number
  readonly max?: number
  readonly label?: string
  readonly valueText?: string
  readonly shape?: TrackShape
  readonly editable?: boolean
}

export const Track: VueWrapper<TrackProps> = wrapVue<TrackProps>('StTrack', 'st-track', [
  'value',
  'max',
  'label',
  'valueText',
  'shape',
  'editable'
])
