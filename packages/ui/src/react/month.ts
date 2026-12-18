// <Month>: <st-month> for React. Props are the element's properties; see ../month.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../month'

export interface MonthProps {
  readonly month?: string | undefined
  readonly today?: string | undefined
  readonly weekStart?: 0 | 1 | undefined
  readonly locale?: string | undefined
  readonly heading?: string | undefined
}

export const Month: Wrapper<MonthProps> = wrap<MonthProps>('st-month')
