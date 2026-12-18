// <EntityCard>: <st-entity-card> for React. Props are the element's properties; see ../entity-card.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../entity-card'

export interface EntityCardProps {
  readonly name?: string | undefined
  readonly kicker?: string | undefined
  readonly href?: string | undefined
  readonly open?: boolean | undefined
  readonly linkLabel?: string | undefined
  readonly expandable?: boolean | undefined
  readonly onStToggle?: ((event: CustomEvent<{ readonly open: boolean }>) => void) | undefined
}

export const EntityCard: Wrapper<EntityCardProps> = wrap<EntityCardProps>('st-entity-card', {
  onStToggle: 'st-toggle'
})
