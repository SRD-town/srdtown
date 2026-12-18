// <Track>: <st-track> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { TrackShape } from '../track'
import '../track'

export type TrackProps = {
  readonly value?: number | undefined
  readonly max?: number | undefined
  readonly label?: string | undefined
  readonly valueText?: string | undefined
  readonly shape?: TrackShape | undefined
  readonly editable?: boolean | undefined
}

export const Track: VueWrapper<TrackProps> = wrapVue<TrackProps>('StTrack', 'st-track', [
  'value',
  'max',
  'label',
  'valueText',
  'shape',
  'editable'
])
