// <Track>: <st-track> for React. Props are the element's properties; see ../track.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { StCountChangeEvent, TrackShape } from '../track'
import '../track'

export type { StCountChangeEvent, TrackShape } from '../track'

export interface TrackProps {
  readonly value?: number | undefined
  readonly max?: number | undefined
  readonly label?: string | undefined
  readonly valueText?: string | undefined
  readonly shape?: TrackShape | undefined
  readonly editable?: boolean | undefined
  readonly onStChange?: ((event: StCountChangeEvent) => void) | undefined
}

export const Track: Wrapper<TrackProps> = wrap<TrackProps>('st-track', {
  onStChange: 'st-change'
})
