// <Tabs>: <st-tabs> for React. Props are the element's properties; see ../tabs.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { StTabsChangeEvent } from '../tabs'
import '../tabs'

export type { StTabsChangeEvent } from '../tabs'

export interface TabsProps {
  readonly selected?: number | undefined
  readonly label?: string | undefined
  readonly onStChange?: ((event: StTabsChangeEvent) => void) | undefined
}

export const Tabs: Wrapper<TabsProps> = wrap<TabsProps>('st-tabs', {
  onStChange: 'st-change'
})
