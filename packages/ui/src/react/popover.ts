// <Popover>: <st-popover> for React. Props are the element's properties; see ../popover.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { StToggleEvent } from '../popover'
import '../popover'

export type { StToggleEvent } from '../popover'

export interface PopoverProps {
  readonly open?: boolean | undefined
  readonly side?: 'bottom' | 'top' | undefined
  readonly align?: 'start' | 'center' | 'end' | undefined
  readonly offset?: number | undefined
  readonly hover?: boolean | undefined
  readonly arrow?: boolean | undefined
  readonly label?: string | undefined
  readonly onStToggle?: ((event: StToggleEvent) => void) | undefined
}

export const Popover: Wrapper<PopoverProps> = wrap<PopoverProps>('st-popover', {
  onStToggle: 'st-toggle'
})
