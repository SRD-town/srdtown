// <Footer>: <st-footer> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { StampVariant } from '../jrvs-works-stamp'
import '../footer'

export type FooterProps = {
  readonly label?: string | undefined
  readonly stamp?: StampVariant | undefined
  readonly stampTarget?: string | undefined
}

export const Footer: VueWrapper<FooterProps> = wrapVue<FooterProps>('StFooter', 'st-footer', [
  'label',
  'stamp',
  'stampTarget'
])
