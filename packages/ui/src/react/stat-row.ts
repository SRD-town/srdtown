// <StatRow>: <st-stat-row> for React. Props are the element's properties; see ../stat-row.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../stat-row'

export interface StatRowProps {
  readonly label?: string
  readonly tiles?: boolean
}

export const StatRow: Wrapper<StatRowProps> = wrap<StatRowProps>('st-stat-row')
