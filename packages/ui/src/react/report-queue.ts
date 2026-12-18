// <ReportQueue>: <st-report-queue> for React. Props are the element's properties; see ../report-queue.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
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
  readonly queue?: ReportQueueData | undefined
  readonly noun?: string | undefined
  readonly busy?: string | undefined
  readonly onStModerate?: ((event: StModerateEvent) => void) | undefined
}

export const ReportQueue: Wrapper<ReportQueueProps> = wrap<ReportQueueProps>('st-report-queue', {
  onStModerate: 'st-moderate'
})
