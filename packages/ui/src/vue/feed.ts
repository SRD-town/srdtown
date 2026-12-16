// <Feed>: <st-feed> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../feed'

export type FeedProps = {
  readonly label?: string
}

export const Feed: VueWrapper<FeedProps> = wrapVue<FeedProps>('StFeed', 'st-feed', ['label'])
