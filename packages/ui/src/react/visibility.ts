// <Visibility>: <st-visibility> for React. Props are the element's properties; see ../visibility.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { VisibilityAudience } from '../visibility'
import '../visibility'

export type { VisibilityAudience } from '../visibility'

export interface VisibilityProps {
  readonly audience?: VisibilityAudience
}

export const Visibility: Wrapper<VisibilityProps> = wrap<VisibilityProps>('st-visibility')
