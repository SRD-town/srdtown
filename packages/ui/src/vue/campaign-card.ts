// <CampaignCard>: <st-campaign-card> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { CampaignCardData, CampaignCardVariant } from '../campaign-card'
import '../campaign-card'

export type CampaignCardProps = {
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
}

export const CampaignCard: VueWrapper<CampaignCardProps> = wrapVue<CampaignCardProps>(
  'StCampaignCard',
  'st-campaign-card',
  [
    'campaign',
    'variant',
    'href',
    'target',
    'openLabel',
    'runningLabel',
    'formingLabel',
    'nextLabel',
    'seatLabel',
    'seatsLabel',
    'fullLabel',
    'byLabel',
    'closed',
    'sessionLabel',
    'nothingLabel',
    'setUpLabel',
    'whoLabel',
    'answerLabel',
    'inLabel',
    'maybeLabel',
    'outLabel',
    'channelLabel',
    'channelOpenLabel',
    'channelNameLabel',
    'noChannelLabel',
    'comingLabel',
    'recapLabel',
    'kithLabel',
    'scheduleLabel',
    'expandLabel',
    'collapseLabel'
  ]
)
