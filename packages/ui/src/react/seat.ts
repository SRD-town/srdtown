// <Seat>: <st-seat> for React. Props are the element's properties; see ../seat.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../seat'

export interface SeatProps {
  readonly name?: string
  readonly player?: string
  readonly detail?: string
  readonly you?: boolean
  readonly away?: boolean
  readonly youLabel?: string
  readonly awayLabel?: string
}

export const Seat: Wrapper<SeatProps> = wrap<SeatProps>('st-seat')
