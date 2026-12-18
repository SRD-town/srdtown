// <Visibility>: <st-visibility> for React. Props are the element's properties; see ../visibility.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { VisibilityAudience } from '../visibility'
import '../visibility'

export type { VisibilityAudience } from '../visibility'

export interface VisibilityProps {
  readonly audience?: VisibilityAudience | undefined
}

export const Visibility: Wrapper<VisibilityProps> = wrap<VisibilityProps>('st-visibility')
