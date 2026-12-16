// <Seat>: <st-seat> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../seat'

export type SeatProps = {
  readonly name?: string
  readonly player?: string
  readonly detail?: string
  readonly you?: boolean
  readonly away?: boolean
  readonly youLabel?: string
  readonly awayLabel?: string
}

export const Seat: VueWrapper<SeatProps> = wrapVue<SeatProps>('StSeat', 'st-seat', [
  'name',
  'player',
  'detail',
  'you',
  'away',
  'youLabel',
  'awayLabel'
])
