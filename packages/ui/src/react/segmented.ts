// <Segmented>: <st-segmented> for React. Props are the element's properties; see ../segmented.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { SegmentedOption } from '../segmented'
import '../segmented'

export type { SegmentedOption } from '../segmented'

export interface SegmentedProps {
  readonly options?: readonly SegmentedOption[] | undefined
  readonly value?: string | undefined
  readonly multiple?: boolean | undefined
  readonly values?: readonly string[] | undefined
  readonly fill?: boolean | undefined
  readonly wrap?: boolean | undefined
  readonly label?: string | undefined
  readonly name?: string | undefined
  readonly disabled?: boolean | undefined
  readonly onChange?: ((event: Event) => void) | undefined
}

export const Segmented: Wrapper<SegmentedProps> = wrap<SegmentedProps>('st-segmented', {
  onChange: 'change'
})
