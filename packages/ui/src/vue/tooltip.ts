// <Tooltip>: <st-tooltip> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../tooltip'

export type TooltipProps = {
  readonly text?: string | undefined
  readonly placement?: 'top' | 'bottom' | undefined
  readonly delay?: number | undefined
}

export const Tooltip: VueWrapper<TooltipProps> = wrapVue<TooltipProps>('StTooltip', 'st-tooltip', [
  'text',
  'placement',
  'delay'
])
