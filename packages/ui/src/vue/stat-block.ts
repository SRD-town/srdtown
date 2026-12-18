// <StatBlock>: <st-stat-block> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { Stat } from '../stat-block'
import '../stat-block'

export type StatBlockProps = {
  readonly stats?: readonly Stat[] | undefined
  readonly label?: string | undefined
  readonly inline?: boolean | undefined
}

export const StatBlock: VueWrapper<StatBlockProps> = wrapVue<StatBlockProps>(
  'StStatBlock',
  'st-stat-block',
  ['stats', 'label', 'inline']
)
