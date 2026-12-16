// <Campaign>: <st-campaign> for React. Props are the element's properties; see ../campaign.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../campaign'

export interface CampaignProps {
  readonly railLabel?: string
}

export const Campaign: Wrapper<CampaignProps> = wrap<CampaignProps>('st-campaign')
