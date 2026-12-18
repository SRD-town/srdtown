// <SheetColumns>: <st-sheet-columns> for React. Props are the element's properties; see ../sheet-columns.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../sheet-columns'

export type SheetColumnsProps = Record<never, never>

export const SheetColumns: Wrapper<SheetColumnsProps> = wrap<SheetColumnsProps>('st-sheet-columns')
