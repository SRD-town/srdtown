// <Dialog>: <st-dialog> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../dialog'

export type DialogProps = {
  readonly open?: boolean | undefined
  readonly heading?: string | undefined
  readonly size?: 'default' | 'wide' | undefined
  readonly closeLabel?: string | undefined
  readonly native?: boolean | undefined
  readonly alert?: boolean | undefined
  readonly contained?: boolean | undefined
  readonly initialFocus?: HTMLElement | null | undefined
  readonly returnFocus?: HTMLElement | null | undefined
}

export const Dialog: VueWrapper<DialogProps> = wrapVue<DialogProps>('StDialog', 'st-dialog', [
  'open',
  'heading',
  'size',
  'closeLabel',
  'native',
  'alert',
  'contained',
  'initialFocus',
  'returnFocus'
])
