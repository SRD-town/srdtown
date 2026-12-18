// <TipJar>: <st-tip-jar> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../tip-jar'

export type TipJarProps = {
  readonly href?: string | undefined
  readonly label?: string | undefined
  readonly target?: string | undefined
}

export const TipJar: VueWrapper<TipJarProps> = wrapVue<TipJarProps>('StTipJar', 'st-tip-jar', [
  'href',
  'label',
  'target'
])
