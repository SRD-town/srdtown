// <CampaignCard>: <st-campaign-card> for React. Props are the element's properties; see ../campaign-card.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type {
  CampaignCardAnswer,
  CampaignCardAnswerDetail,
  CampaignCardChannel,
  CampaignCardData,
  CampaignCardRecap,
  CampaignCardSeat,
  CampaignCardTally,
  CampaignCardVariant,
  MemberTable
} from '../campaign-card'
export { memberCampaign } from '../campaign-card'
import '../campaign-card'

export type {
  CampaignCardAnswer,
  CampaignCardAnswerDetail,
  CampaignCardChannel,
  CampaignCardData,
  CampaignCardRecap,
  CampaignCardSeat,
  CampaignCardTally,
  CampaignCardVariant,
  MemberTable
}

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
  readonly closed?: boolean
  readonly sessionLabel?: string
  readonly nothingLabel?: string
  readonly setUpLabel?: string
  readonly whoLabel?: string
  readonly answerLabel?: string
  readonly inLabel?: string
  readonly maybeLabel?: string
  readonly outLabel?: string
  readonly channelLabel?: string
  readonly channelOpenLabel?: string
  readonly channelNameLabel?: string
  readonly noChannelLabel?: string
  readonly comingLabel?: string
  readonly recapLabel?: string
  readonly kithLabel?: string
  readonly scheduleLabel?: string
  readonly expandLabel?: string
  readonly collapseLabel?: string
  /** Member variant: the reader picked an answer; save it and hand back `campaign` with it. */
  readonly onStAnswer?: (event: CustomEvent<CampaignCardAnswerDetail>) => void
  /** Member variant: opened or closed. */
  readonly onStToggle?: (event: CustomEvent<{ readonly open: boolean }>) => void
}

export const CampaignCard: Wrapper<CampaignCardProps> = wrap<CampaignCardProps>(
  'st-campaign-card',
  {
    onStAnswer: 'st-answer',
    onStToggle: 'st-toggle'
  }
)
