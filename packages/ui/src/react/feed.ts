// <Feed>: <st-feed> for React. Props are the element's properties; see ../feed.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../feed'

export interface FeedProps {
  readonly label?: string
}

export const Feed: Wrapper<FeedProps> = wrap<FeedProps>('st-feed', {})
