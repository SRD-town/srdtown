// <EntityCard>: <st-entity-card> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../entity-card'

export type EntityCardProps = {
  readonly name?: string | undefined
  readonly kicker?: string | undefined
  readonly href?: string | undefined
  readonly open?: boolean | undefined
  readonly linkLabel?: string | undefined
  readonly expandable?: boolean | undefined
}

export const EntityCard: VueWrapper<EntityCardProps> = wrapVue<EntityCardProps>(
  'StEntityCard',
  'st-entity-card',
  ['name', 'kicker', 'href', 'open', 'linkLabel', 'expandable']
)
