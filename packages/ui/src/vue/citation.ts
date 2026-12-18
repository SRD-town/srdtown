// <Citation>: <st-citation> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../citation'

export type CitationProps = {
  readonly book?: string | undefined
  readonly page?: number | undefined
  readonly href?: string | undefined
  readonly printings?: number | undefined
  readonly separator?: string | undefined
}

export const Citation: VueWrapper<CitationProps> = wrapVue<CitationProps>(
  'StCitation',
  'st-citation',
  ['book', 'page', 'href', 'printings', 'separator']
)
