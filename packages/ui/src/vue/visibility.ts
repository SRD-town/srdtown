// <Visibility>: <st-visibility> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { VisibilityAudience } from '../visibility'
import '../visibility'

export type VisibilityProps = {
  readonly audience?: VisibilityAudience
}

export const Visibility: VueWrapper<VisibilityProps> = wrapVue<VisibilityProps>(
  'StVisibility',
  'st-visibility',
  ['audience']
)
