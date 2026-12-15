// <KithTownStamp>: <st-kithtown-stamp> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../kithtown-stamp'

export type KithTownStampProps = {
  readonly href?: string
  readonly target?: string
  readonly markOnly?: boolean
}

export const KithTownStamp: VueWrapper<KithTownStampProps> = wrapVue<KithTownStampProps>(
  'StKithTownStamp',
  'st-kithtown-stamp',
  ['href', 'target', 'markOnly']
)
