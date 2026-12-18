// <KithTownStamp>: <st-kithtown-stamp> for React. Props are the element's properties; see ../kithtown-stamp.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../kithtown-stamp'

export interface KithTownStampProps {
  readonly href?: string | undefined
  readonly target?: string | undefined
  readonly markOnly?: boolean | undefined
}

export const KithTownStamp: Wrapper<KithTownStampProps> =
  wrap<KithTownStampProps>('st-kithtown-stamp')
