// <Grid>: <st-grid> for React. Props are the element's properties; see ../grid.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { Space } from '../grid'
import '../grid'

export interface GridProps {
  readonly gap?: Space | undefined
  readonly min?: 'narrow' | 'wide' | undefined
}

export const Grid: Wrapper<GridProps> = wrap<GridProps>('st-grid')
