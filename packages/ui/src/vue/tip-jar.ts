// <TipJar>: <st-tip-jar> for Vue. Props are the element's properties.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../tip-jar'

export type TipJarProps = {
  readonly href?: string
  readonly label?: string
  readonly target?: string
}

export const TipJar: VueWrapper<TipJarProps> = wrapVue<TipJarProps>('StTipJar', 'st-tip-jar', [
  'href',
  'label',
  'target'
])
