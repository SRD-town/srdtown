// <Visibility>: <st-visibility> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { VisibilityAudience } from '../visibility'
import '../visibility'

export type VisibilityProps = {
  readonly audience?: VisibilityAudience | undefined
}

export const Visibility: VueWrapper<VisibilityProps> = wrapVue<VisibilityProps>(
  'StVisibility',
  'st-visibility',
  ['audience']
)
