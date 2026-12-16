// <LicenceTick>: <st-licence-tick> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../licence-tick'

export type LicenceTickProps = {
  readonly licence?: string
  readonly checked?: boolean
  readonly disabled?: boolean
}

export const LicenceTick: VueWrapper<LicenceTickProps> = wrapVue<LicenceTickProps>(
  'StLicenceTick',
  'st-licence-tick',
  ['licence', 'checked', 'disabled']
)
