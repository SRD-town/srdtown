// <Live>: <st-live> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { LiveMode, LiveTab } from '../live'
import '../live'

export type LiveProps = {
  readonly open?: LiveTab | undefined
  readonly mode?: LiveMode | undefined
  readonly mainLabel?: string | undefined
  readonly sideLabel?: string | undefined
  readonly bottomLabel?: string | undefined
  readonly tabsLabel?: string | undefined
  readonly tabOrder?: string | undefined
  readonly waiting?: string | undefined
  readonly waitingLabel?: string | undefined
}

export const Live: VueWrapper<LiveProps> = wrapVue<LiveProps>('StLive', 'st-live', [
  'open',
  'mode',
  'mainLabel',
  'sideLabel',
  'bottomLabel',
  'tabsLabel',
  'tabOrder',
  'waiting',
  'waitingLabel'
])
