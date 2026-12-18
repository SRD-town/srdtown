// <Tab>: <st-tab> for React. Props are the element's properties; see ../tab.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../tab'

export interface TabProps {
  readonly selected?: boolean | undefined
}

export const Tab: Wrapper<TabProps> = wrap<TabProps>('st-tab')
