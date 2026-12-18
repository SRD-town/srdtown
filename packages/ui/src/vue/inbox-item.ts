// <InboxItem>: <st-inbox-item> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../inbox-item'

export type InboxItemProps = {
  readonly heading?: string | undefined
  readonly time?: string | undefined
  readonly datetime?: string | undefined
}

export const InboxItem: VueWrapper<InboxItemProps> = wrapVue<InboxItemProps>(
  'StInboxItem',
  'st-inbox-item',
  ['heading', 'time', 'datetime']
)
