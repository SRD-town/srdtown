// <Citation>: <st-citation> for React. Props are the element's properties; see ../citation.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../citation'

export interface CitationProps {
  readonly book?: string | undefined
  readonly page?: number | undefined
  readonly href?: string | undefined
  readonly printings?: number | undefined
  readonly separator?: string | undefined
}

export const Citation: Wrapper<CitationProps> = wrap<CitationProps>('st-citation')
