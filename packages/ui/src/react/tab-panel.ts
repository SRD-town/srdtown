// <TabPanel>: <st-tab-panel> for React. Props are the element's properties; see ../tab-panel.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../tab-panel'

export interface TabPanelProps {
  readonly label?: string | undefined
  readonly selected?: boolean | undefined
}

export const TabPanel: Wrapper<TabPanelProps> = wrap<TabPanelProps>('st-tab-panel')
