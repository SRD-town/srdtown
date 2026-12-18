// <DataTable>: <st-data-table> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../data-table'

export type DataTableProps = Record<never, never>

export const DataTable: VueWrapper<DataTableProps> = wrapVue<DataTableProps>(
  'StDataTable',
  'st-data-table',
  []
)
