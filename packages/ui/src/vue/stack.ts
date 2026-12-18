// <Stack>: <st-stack> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { Space } from '../stack'
import '../stack'

export type StackProps = {
  readonly gap?: Space | undefined
  readonly align?: 'start' | 'center' | 'end' | undefined
}

export const Stack: VueWrapper<StackProps> = wrapVue<StackProps>('StStack', 'st-stack', [
  'gap',
  'align'
])
