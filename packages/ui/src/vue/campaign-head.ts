// <CampaignHead>: <st-campaign-head> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../campaign-head'

export type CampaignHeadProps = {
  readonly heading?: string | undefined
}

export const CampaignHead: VueWrapper<CampaignHeadProps> = wrapVue<CampaignHeadProps>(
  'StCampaignHead',
  'st-campaign-head',
  ['heading']
)
