// <Seat>: <st-seat> for React. Props are the element's properties; see ../seat.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../seat'

export interface SeatProps {
  readonly name?: string | undefined
  readonly player?: string | undefined
  readonly detail?: string | undefined
  readonly you?: boolean | undefined
  readonly away?: boolean | undefined
  readonly youLabel?: string | undefined
  readonly awayLabel?: string | undefined
}

export const Seat: Wrapper<SeatProps> = wrap<SeatProps>('st-seat')
