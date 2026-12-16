// <Clock>: <st-clock> for React. Props are the element's properties; see ../clock.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { StCountChangeEvent } from '../clock'
import '../clock'

export type { StCountChangeEvent } from '../clock'

export interface ClockProps {
  readonly value?: number
  readonly segments?: number
  readonly label?: string
  readonly valueText?: string
  readonly editable?: boolean
  readonly onStChange?: (event: StCountChangeEvent) => void
}

export const Clock: Wrapper<ClockProps> = wrap<ClockProps>('st-clock', { onStChange: 'st-change' })
