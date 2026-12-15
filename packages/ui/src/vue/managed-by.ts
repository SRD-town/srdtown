// <ManagedBy>: <st-managed-by> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../managed-by'

export type ManagedByProps = {
  readonly name?: string | undefined
  readonly href?: string | undefined
  readonly target?: string | undefined
}

export const ManagedBy: VueWrapper<ManagedByProps> = wrapVue<ManagedByProps>(
  'StManagedBy',
  'st-managed-by',
  ['name', 'href', 'target']
)
