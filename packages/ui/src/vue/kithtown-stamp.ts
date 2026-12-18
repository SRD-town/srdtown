// <KithTownStamp>: <st-kithtown-stamp> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../kithtown-stamp'

export type KithTownStampProps = {
  readonly href?: string | undefined
  readonly target?: string | undefined
  readonly markOnly?: boolean | undefined
}

export const KithTownStamp: VueWrapper<KithTownStampProps> = wrapVue<KithTownStampProps>(
  'StKithTownStamp',
  'st-kithtown-stamp',
  ['href', 'target', 'markOnly']
)
