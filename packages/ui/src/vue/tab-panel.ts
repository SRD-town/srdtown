// <TabPanel>: <st-tab-panel> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../tab-panel'

export type TabPanelProps = {
  readonly label?: string | undefined
  readonly selected?: boolean | undefined
}

export const TabPanel: VueWrapper<TabPanelProps> = wrapVue<TabPanelProps>(
  'StTabPanel',
  'st-tab-panel',
  ['label', 'selected']
)
