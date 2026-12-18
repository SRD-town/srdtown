// <CampaignHead>: <st-campaign-head> for React. Props are the element's properties; see ../campaign-head.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../campaign-head'

export interface CampaignHeadProps {
  readonly heading?: string | undefined
}

export const CampaignHead: Wrapper<CampaignHeadProps> = wrap<CampaignHeadProps>('st-campaign-head')
