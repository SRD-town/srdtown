// <Sheet>: <st-sheet> for React. Props are the element's properties; see ../sheet.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../sheet'

export interface SheetProps {
  readonly railLabel?: string
}

export const Sheet: Wrapper<SheetProps> = wrap<SheetProps>('st-sheet')
