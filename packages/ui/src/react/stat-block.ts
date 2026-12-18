// <StatBlock>: <st-stat-block> for React. Props are the element's properties; see ../stat-block.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { Stat } from '../stat-block'
import '../stat-block'

export type { Stat } from '../stat-block'

export interface StatBlockProps {
  readonly stats?: readonly Stat[] | undefined
  readonly label?: string | undefined
  readonly inline?: boolean | undefined
}

export const StatBlock: Wrapper<StatBlockProps> = wrap<StatBlockProps>('st-stat-block')
