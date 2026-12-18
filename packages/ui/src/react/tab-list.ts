// <TabList>: <st-tab-list> for React. Props are the element's properties; see ../tab-list.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../tab-list'

export interface TabListProps {
  readonly label?: string | undefined
}

export const TabList: Wrapper<TabListProps> = wrap<TabListProps>('st-tab-list')
