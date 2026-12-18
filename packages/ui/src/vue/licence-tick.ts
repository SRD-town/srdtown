// <LicenceTick>: <st-licence-tick> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../licence-tick'

export type LicenceTickProps = {
  readonly licence?: string | undefined
  readonly checked?: boolean | undefined
  readonly disabled?: boolean | undefined
}

export const LicenceTick: VueWrapper<LicenceTickProps> = wrapVue<LicenceTickProps>(
  'StLicenceTick',
  'st-licence-tick',
  ['licence', 'checked', 'disabled']
)
