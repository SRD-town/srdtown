// <SheetColumns>: <st-sheet-columns> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../sheet-columns'

export type SheetColumnsProps = Record<never, never>

export const SheetColumns: VueWrapper<SheetColumnsProps> = wrapVue<SheetColumnsProps>(
  'StSheetColumns',
  'st-sheet-columns',
  []
)
