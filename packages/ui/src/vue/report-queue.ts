// <ReportQueue>: <st-report-queue> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { ReportQueueData } from '../report-queue'
import '../report-queue'

export type ReportQueueProps = {
  readonly queue?: ReportQueueData
  readonly noun?: string
  readonly busy?: string
}

export const ReportQueue: VueWrapper<ReportQueueProps> = wrapVue<ReportQueueProps>(
  'StReportQueue',
  'st-report-queue',
  ['queue', 'noun', 'busy']
)
