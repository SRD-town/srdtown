// <Radio>: <st-radio> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../radio'

export type RadioProps = {
  readonly value?: string | undefined
  readonly checked?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly native?: boolean | undefined
  /** Its name when it has no words. */
  readonly 'aria-label'?: string | undefined
}

export const Radio: VueWrapper<RadioProps> = wrapVue<RadioProps>('StRadio', 'st-radio', [
  'value',
  'checked',
  'disabled',
  'native',
  'aria-label'
])
