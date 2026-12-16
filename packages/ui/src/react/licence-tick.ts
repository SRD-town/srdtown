// <LicenceTick>: <st-licence-tick> for React. Props are the element's properties; see ../licence-tick.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { StTickEvent } from '../licence-tick'
import '../licence-tick'

export type { StTickEvent } from '../licence-tick'

export interface LicenceTickProps {
  readonly licence?: string
  readonly checked?: boolean
  readonly disabled?: boolean
  readonly onStTick?: (event: StTickEvent) => void
}

export const LicenceTick: Wrapper<LicenceTickProps> = wrap<LicenceTickProps>('st-licence-tick', {
  onStTick: 'st-tick'
})
