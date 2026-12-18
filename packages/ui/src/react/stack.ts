// <Stack>: <st-stack> for React. Props are the element's properties; see ../stack.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { Space } from '../stack'
import '../stack'

export interface StackProps {
  readonly gap?: Space | undefined
  readonly align?: 'start' | 'center' | 'end' | undefined
}

export const Stack: Wrapper<StackProps> = wrap<StackProps>('st-stack')
