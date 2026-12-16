// <Track>: <st-track> for React. Props are the element's properties; see ../track.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { StCountChangeEvent, TrackShape } from '../track'
import '../track'

export type { StCountChangeEvent, TrackShape } from '../track'

export interface TrackProps {
  readonly value?: number
  readonly max?: number
  readonly label?: string
  readonly valueText?: string
  readonly shape?: TrackShape
  readonly editable?: boolean
  readonly onStChange?: (event: StCountChangeEvent) => void
}

export const Track: Wrapper<TrackProps> = wrap<TrackProps>('st-track', { onStChange: 'st-change' })
