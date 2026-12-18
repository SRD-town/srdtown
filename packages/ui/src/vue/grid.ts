// <Grid>: <st-grid> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { Space } from '../grid'
import '../grid'

export type GridProps = {
  readonly gap?: Space | undefined
  readonly min?: 'narrow' | 'wide' | undefined
}

export const Grid: VueWrapper<GridProps> = wrapVue<GridProps>('StGrid', 'st-grid', ['gap', 'min'])
