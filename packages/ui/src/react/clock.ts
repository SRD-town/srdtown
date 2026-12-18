// <Clock>: <st-clock> for React. Props are the element's properties; see ../clock.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { StCountChangeEvent } from '../clock'
import '../clock'

export type { StCountChangeEvent } from '../clock'

export interface ClockProps {
  readonly value?: number | undefined
  readonly segments?: number | undefined
  readonly label?: string | undefined
  readonly valueText?: string | undefined
  readonly editable?: boolean | undefined
  readonly onStChange?: ((event: StCountChangeEvent) => void) | undefined
}

export const Clock: Wrapper<ClockProps> = wrap<ClockProps>('st-clock', {
  onStChange: 'st-change'
})
