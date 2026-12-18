// <Toaster>: <st-toaster> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { ToasterIcons, ToasterPosition } from '../toaster'
import '../toaster'

export type ToasterProps = {
  readonly closeLabel?: string | undefined
  readonly position?: ToasterPosition | undefined
  readonly icons?: ToasterIcons | undefined
  readonly label?: string | undefined
}

export const Toaster: VueWrapper<ToasterProps> = wrapVue<ToasterProps>('StToaster', 'st-toaster', [
  'closeLabel',
  'position',
  'icons',
  'label'
])
