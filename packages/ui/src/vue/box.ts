// <Box>: <st-box> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { Space, BoxTone } from '../box'
import '../box'

export type BoxProps = {
  readonly label?: string | undefined
  readonly tone?: BoxTone | undefined
  readonly pad?: Space | undefined
  readonly flush?: boolean | undefined
  readonly native?: boolean | undefined
}

export const Box: VueWrapper<BoxProps> = wrapVue<BoxProps>('StBox', 'st-box', [
  'label',
  'tone',
  'pad',
  'flush',
  'native'
])
