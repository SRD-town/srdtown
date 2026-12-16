// <Sheet>: <st-sheet> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../sheet'

export type SheetProps = {
  readonly railLabel?: string
}

export const Sheet: VueWrapper<SheetProps> = wrapVue<SheetProps>('StSheet', 'st-sheet', [
  'railLabel'
])
