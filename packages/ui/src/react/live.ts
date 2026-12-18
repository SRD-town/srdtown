// <Live>: <st-live> for React. Props are the element's properties; see ../live.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { LiveMode, LiveTab, StLiveOpenEvent } from '../live'
import '../live'

export type { LiveMode, LiveRegion, LiveTab, StLiveOpenEvent } from '../live'

export interface LiveProps {
  readonly open?: LiveTab | undefined
  readonly mode?: LiveMode | undefined
  readonly mainLabel?: string | undefined
  readonly sideLabel?: string | undefined
  readonly bottomLabel?: string | undefined
  readonly tabsLabel?: string | undefined
  readonly tabOrder?: string | undefined
  readonly waiting?: string | undefined
  readonly waitingLabel?: string | undefined
  readonly onStLiveOpen?: ((event: StLiveOpenEvent) => void) | undefined
}

export const Live: Wrapper<LiveProps> = wrap<LiveProps>('st-live', {
  onStLiveOpen: 'st-live-open'
})
