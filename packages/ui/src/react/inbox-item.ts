// <InboxItem>: <st-inbox-item> for React. Props are the element's properties; see ../inbox-item.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../inbox-item'

export interface InboxItemProps {
  readonly heading?: string | undefined
  readonly time?: string | undefined
  readonly datetime?: string | undefined
}

export const InboxItem: Wrapper<InboxItemProps> = wrap<InboxItemProps>('st-inbox-item')
