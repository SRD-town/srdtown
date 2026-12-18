// <TabList>: <st-tab-list> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../tab-list'

export type TabListProps = {
  readonly label?: string | undefined
}

export const TabList: VueWrapper<TabListProps> = wrapVue<TabListProps>('StTabList', 'st-tab-list', [
  'label'
])
