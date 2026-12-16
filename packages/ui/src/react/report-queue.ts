// <ReportQueue>: <st-report-queue> for React. Props are the element's properties; see ../report-queue.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { ReportQueueData, StModerateEvent } from '../report-queue'
import '../report-queue'

export type {
  ModerateAction,
  ReportQueueData,
  ReportQueueItem,
  StModerateEvent
} from '../report-queue'

export interface ReportQueueProps {
  readonly queue?: ReportQueueData
  readonly noun?: string
  readonly busy?: string
  readonly onStModerate?: (event: StModerateEvent) => void
}

export const ReportQueue: Wrapper<ReportQueueProps> = wrap<ReportQueueProps>('st-report-queue', {
  onStModerate: 'st-moderate'
})
