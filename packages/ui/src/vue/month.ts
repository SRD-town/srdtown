// <Month>: <st-month> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../month'

export type MonthProps = {
  readonly month?: string | undefined
  readonly today?: string | undefined
  readonly weekStart?: 0 | 1 | undefined
  readonly locale?: string | undefined
  readonly heading?: string | undefined
}

export const Month: VueWrapper<MonthProps> = wrapVue<MonthProps>('StMonth', 'st-month', [
  'month',
  'today',
  'weekStart',
  'locale',
  'heading'
])
