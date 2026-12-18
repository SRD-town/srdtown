// <Cluster>: <st-cluster> for React. Props are the element's properties; see ../cluster.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { Space } from '../cluster'
import '../cluster'

export interface ClusterProps {
  readonly gap?: Space | undefined
  readonly justify?: 'start' | 'center' | 'end' | 'between' | undefined
  readonly align?: 'center' | 'start' | 'baseline' | undefined
  readonly nowrap?: boolean | undefined
}

export const Cluster: Wrapper<ClusterProps> = wrap<ClusterProps>('st-cluster')
