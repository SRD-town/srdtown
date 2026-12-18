// <StatRow>: <st-stat-row> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../stat-row'

export type StatRowProps = {
  readonly label?: string | undefined
  readonly tiles?: boolean | undefined
}

export const StatRow: VueWrapper<StatRowProps> = wrapVue<StatRowProps>('StStatRow', 'st-stat-row', [
  'label',
  'tiles'
])
