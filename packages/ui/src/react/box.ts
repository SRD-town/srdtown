// <Box>: <st-box> for React. Props are the element's properties; see ../box.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { Space, BoxTone } from '../box'
import '../box'

export type { BoxTone } from '../box'

export interface BoxProps {
  readonly label?: string | undefined
  readonly tone?: BoxTone | undefined
  readonly pad?: Space | undefined
  readonly flush?: boolean | undefined
  readonly native?: boolean | undefined
}

export const Box: Wrapper<BoxProps> = wrap<BoxProps>('st-box')
