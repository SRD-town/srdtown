// <Seat>: <st-seat> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../seat'

export type SeatProps = {
  readonly name?: string | undefined
  readonly player?: string | undefined
  readonly detail?: string | undefined
  readonly you?: boolean | undefined
  readonly away?: boolean | undefined
  readonly youLabel?: string | undefined
  readonly awayLabel?: string | undefined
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
