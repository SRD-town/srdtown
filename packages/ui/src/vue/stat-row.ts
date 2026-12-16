// <StatRow>: <st-stat-row> for Vue. Props are the element's properties.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../stat-row'

export type StatRowProps = {
  readonly label?: string
  readonly tiles?: boolean
}

export const StatRow: VueWrapper<StatRowProps> = wrapVue<StatRowProps>('StStatRow', 'st-stat-row', [
  'label',
  'tiles'
])
