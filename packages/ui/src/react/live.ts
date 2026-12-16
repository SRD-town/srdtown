// <Live>: <st-live> for React. Props are the element's properties; see ../live.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { LiveMode, LiveTab, StLiveOpenEvent } from '../live'
import '../live'

export type { LiveMode, LiveRegion, LiveTab, StLiveOpenEvent } from '../live'

export interface LiveProps {
  readonly open?: LiveTab
  readonly mode?: LiveMode
  readonly mainLabel?: string
  readonly sideLabel?: string
  readonly bottomLabel?: string
  readonly tabsLabel?: string
  readonly tabOrder?: string
  readonly waiting?: string
  readonly waitingLabel?: string
  readonly onStLiveOpen?: (event: StLiveOpenEvent) => void
}

export const Live: Wrapper<LiveProps> = wrap<LiveProps>('st-live', { onStLiveOpen: 'st-live-open' })
