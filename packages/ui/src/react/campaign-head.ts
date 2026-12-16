// <CampaignHead>: <st-campaign-head> for React. Props are the element's properties; see ../campaign-head.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../campaign-head'

export interface CampaignHeadProps {
  readonly heading?: string
}

export const CampaignHead: Wrapper<CampaignHeadProps> = wrap<CampaignHeadProps>('st-campaign-head')
