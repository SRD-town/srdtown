// <Segmented>: <st-segmented> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { SegmentedOption } from '../segmented'
import '../segmented'

export type SegmentedProps = {
  readonly options?: readonly SegmentedOption[] | undefined
  readonly value?: string | undefined
  readonly multiple?: boolean | undefined
  readonly values?: readonly string[] | undefined
  readonly fill?: boolean | undefined
  readonly wrap?: boolean | undefined
  readonly label?: string | undefined
  readonly name?: string | undefined
  readonly disabled?: boolean | undefined
}

export const Segmented: VueWrapper<SegmentedProps> = wrapVue<SegmentedProps>(
  'StSegmented',
  'st-segmented',
  ['options', 'value', 'multiple', 'values', 'fill', 'wrap', 'label', 'name', 'disabled']
)
