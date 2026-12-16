// <Live>: <st-live> for React. Props are the element's properties; see ../live.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { LiveMode, LiveRegion, StLiveOpenEvent } from '../live'
import '../live'

export type { LiveMode, LiveRegion, StLiveOpenEvent } from '../live'

export interface LiveProps {
  readonly open?: LiveRegion
  readonly mode?: LiveMode
  readonly mainLabel?: string
  readonly sideLabel?: string
  readonly bottomLabel?: string
  readonly tabsLabel?: string
  readonly waiting?: string
  readonly waitingLabel?: string
  readonly onStLiveOpen?: (event: StLiveOpenEvent) => void
}

export const Live: Wrapper<LiveProps> = wrap<LiveProps>('st-live', { onStLiveOpen: 'st-live-open' })
