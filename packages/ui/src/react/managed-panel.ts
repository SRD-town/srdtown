// <ManagedPanel>: <st-managed-panel> for React. Props are the element's properties; see ../managed-panel.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../managed-panel'

export interface ManagedPanelProps {
  readonly heading?: string | undefined
  readonly href?: string | undefined
  readonly target?: string | undefined
  readonly when?: string | undefined
  readonly datetime?: string | undefined
}

export const ManagedPanel: Wrapper<ManagedPanelProps> = wrap<ManagedPanelProps>('st-managed-panel')
