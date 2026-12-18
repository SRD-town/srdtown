// <State>: <st-state> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { StateKind } from '../state'
import '../state'

export type StateProps = {
  readonly kind?: StateKind | undefined
  /** An empty heading draws none: the site titles the state itself. */
  readonly heading?: string | undefined
  readonly message?: string | undefined
  readonly compact?: boolean | undefined
}

export const State: VueWrapper<StateProps> = wrapVue<StateProps>('StState', 'st-state', [
  'kind',
  'heading',
  'message',
  'compact'
])
