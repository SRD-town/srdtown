// <JrvsWorksStamp>: <st-jrvs-works-stamp> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { StampVariant } from '../jrvs-works-stamp'
import '../jrvs-works-stamp'

export type JrvsWorksStampProps = {
  readonly href?: string | undefined
  readonly target?: string | undefined
  readonly variant?: StampVariant | undefined
}

export const JrvsWorksStamp: VueWrapper<JrvsWorksStampProps> = wrapVue<JrvsWorksStampProps>(
  'StJrvsWorksStamp',
  'st-jrvs-works-stamp',
  ['href', 'target', 'variant']
)
