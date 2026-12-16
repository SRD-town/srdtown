// <SheetColumns>: <st-sheet-columns> for React; see ../sheet-columns.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../sheet-columns'

export type SheetColumnsProps = Record<never, never>

export const SheetColumns: Wrapper<SheetColumnsProps> = wrap<SheetColumnsProps>('st-sheet-columns')
