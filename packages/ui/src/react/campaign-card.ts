// <CampaignCard>: <st-campaign-card> for React. Props are the element's properties; see ../campaign-card.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { CampaignCardData, CampaignCardVariant } from '../campaign-card'
import '../campaign-card'

export type { CampaignCardData, CampaignCardVariant }

export interface CampaignCardProps {
  readonly campaign?: CampaignCardData
  readonly variant?: CampaignCardVariant
  readonly href?: string
  readonly target?: string
  readonly openLabel?: string
  readonly runningLabel?: string
  readonly formingLabel?: string
  readonly nextLabel?: string
  readonly seatLabel?: string
  readonly seatsLabel?: string
  readonly fullLabel?: string
  readonly byLabel?: string
}

export const CampaignCard: Wrapper<CampaignCardProps> = wrap<CampaignCardProps>('st-campaign-card')
