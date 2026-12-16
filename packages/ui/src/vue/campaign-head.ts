// <CampaignHead>: <st-campaign-head> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../campaign-head'

export type CampaignHeadProps = {
  readonly heading?: string
}

export const CampaignHead: VueWrapper<CampaignHeadProps> = wrapVue<CampaignHeadProps>(
  'StCampaignHead',
  'st-campaign-head',
  ['heading']
)
