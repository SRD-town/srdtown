// <Feed>: <st-feed> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../feed'

export type FeedProps = {
  readonly label?: string | undefined
}

export const Feed: VueWrapper<FeedProps> = wrapVue<FeedProps>('StFeed', 'st-feed', ['label'])
