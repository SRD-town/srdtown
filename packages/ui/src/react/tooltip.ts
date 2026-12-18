// <Tooltip>: <st-tooltip> for React. Props are the element's properties; see ../tooltip.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../tooltip'

export interface TooltipProps {
  readonly text?: string | undefined
  readonly placement?: 'top' | 'bottom' | undefined
  readonly delay?: number | undefined
}

export const Tooltip: Wrapper<TooltipProps> = wrap<TooltipProps>('st-tooltip')
