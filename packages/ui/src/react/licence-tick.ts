// <LicenceTick>: <st-licence-tick> for React. Props are the element's properties; see ../licence-tick.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { StTickEvent } from '../licence-tick'
import '../licence-tick'

export type { StTickEvent } from '../licence-tick'

export interface LicenceTickProps {
  readonly licence?: string | undefined
  readonly checked?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly onStTick?: ((event: StTickEvent) => void) | undefined
}

export const LicenceTick: Wrapper<LicenceTickProps> = wrap<LicenceTickProps>('st-licence-tick', {
  onStTick: 'st-tick'
})
