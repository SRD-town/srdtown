// <Search>: <st-search> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { SearchResult } from '../search'
import '../search'

export type SearchProps = {
  readonly label?: string | undefined
  readonly placeholder?: string | undefined
  readonly query?: string | undefined
  readonly results?: readonly SearchResult[] | undefined
  readonly filter?: boolean | undefined
  readonly autoactive?: boolean | undefined
  /** The children are the field and the list; the element drives them. */
  readonly own?: boolean | undefined
  readonly variant?: 'inline' | 'hero' | undefined
  readonly emptyLabel?: string | undefined
}

export const Search: VueWrapper<SearchProps> = wrapVue<SearchProps>('StSearch', 'st-search', [
  'label',
  'placeholder',
  'query',
  'results',
  'filter',
  'autoactive',
  'own',
  'variant',
  'emptyLabel'
])
