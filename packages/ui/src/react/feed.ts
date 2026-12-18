// <Feed>: <st-feed> for React. Props are the element's properties; see ../feed.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../feed'

export interface FeedProps {
  readonly label?: string | undefined
}

export const Feed: Wrapper<FeedProps> = wrap<FeedProps>('st-feed')
