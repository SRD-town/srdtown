// <StatRow>: <st-stat-row> for React. Props are the element's properties; see ../stat-row.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../stat-row'

export interface StatRowProps {
  readonly label?: string | undefined
  readonly tiles?: boolean | undefined
}

export const StatRow: Wrapper<StatRowProps> = wrap<StatRowProps>('st-stat-row')
