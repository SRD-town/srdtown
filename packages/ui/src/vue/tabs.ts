// <Tabs>: <st-tabs> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../tabs'

export type TabsProps = {
  readonly selected?: number | undefined
  readonly label?: string | undefined
}

export const Tabs: VueWrapper<TabsProps> = wrapVue<TabsProps>('StTabs', 'st-tabs', [
  'selected',
  'label'
])
