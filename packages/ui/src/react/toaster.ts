// <Toaster>: <st-toaster> for React. Props are the element's properties; see ../toaster.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { ToasterIcons, ToasterPosition } from '../toaster'
import '../toaster'

export type {
  ToastAction,
  ToastOptions,
  ToastRecord,
  ToasterIcons,
  ToasterPosition
} from '../toaster'

export interface ToasterProps {
  readonly closeLabel?: string | undefined
  readonly position?: ToasterPosition | undefined
  readonly icons?: ToasterIcons | undefined
  readonly label?: string | undefined
}

export const Toaster: Wrapper<ToasterProps> = wrap<ToasterProps>('st-toaster')
