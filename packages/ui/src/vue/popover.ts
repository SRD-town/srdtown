// <Popover>: <st-popover> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../popover'

export type PopoverProps = {
  readonly open?: boolean | undefined
  readonly side?: 'bottom' | 'top' | undefined
  readonly align?: 'start' | 'center' | 'end' | undefined
  readonly offset?: number | undefined
  readonly hover?: boolean | undefined
  readonly arrow?: boolean | undefined
  readonly label?: string | undefined
}

export const Popover: VueWrapper<PopoverProps> = wrapVue<PopoverProps>('StPopover', 'st-popover', [
  'open',
  'side',
  'align',
  'offset',
  'hover',
  'arrow',
  'label'
])
