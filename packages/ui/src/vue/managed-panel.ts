// <ManagedPanel>: <st-managed-panel> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../managed-panel'

export type ManagedPanelProps = {
  readonly heading?: string | undefined
  readonly href?: string | undefined
  readonly target?: string | undefined
  readonly when?: string | undefined
  readonly datetime?: string | undefined
}

export const ManagedPanel: VueWrapper<ManagedPanelProps> = wrapVue<ManagedPanelProps>(
  'StManagedPanel',
  'st-managed-panel',
  ['heading', 'href', 'target', 'when', 'datetime']
)
