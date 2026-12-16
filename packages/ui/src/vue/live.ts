// <Live>: <st-live> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { LiveMode, LiveTab } from '../live'
import '../live'

export type LiveProps = {
  readonly open?: LiveTab
  readonly mode?: LiveMode
  readonly mainLabel?: string
  readonly sideLabel?: string
  readonly bottomLabel?: string
  readonly tabsLabel?: string
  readonly tabOrder?: string
  readonly waiting?: string
  readonly waitingLabel?: string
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
