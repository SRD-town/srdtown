// <ReportQueue>: <st-report-queue> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { ReportQueueData } from '../report-queue'
import '../report-queue'

export type ReportQueueProps = {
  readonly queue?: ReportQueueData | undefined
  readonly noun?: string | undefined
  readonly busy?: string | undefined
}

export const ReportQueue: VueWrapper<ReportQueueProps> = wrapVue<ReportQueueProps>(
  'StReportQueue',
  'st-report-queue',
  ['queue', 'noun', 'busy']
)
