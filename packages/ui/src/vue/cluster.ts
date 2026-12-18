// <Cluster>: <st-cluster> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { Space } from '../cluster'
import '../cluster'

export type ClusterProps = {
  readonly gap?: Space | undefined
  readonly justify?: 'start' | 'center' | 'end' | 'between' | undefined
  readonly align?: 'center' | 'start' | 'baseline' | undefined
  readonly nowrap?: boolean | undefined
}

export const Cluster: VueWrapper<ClusterProps> = wrapVue<ClusterProps>('StCluster', 'st-cluster', [
  'gap',
  'justify',
  'align',
  'nowrap'
])
