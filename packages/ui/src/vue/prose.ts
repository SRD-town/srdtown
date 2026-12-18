// <Prose>: <st-prose> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../prose'

export type ProseProps = Record<never, never>

export const Prose: VueWrapper<ProseProps> = wrapVue<ProseProps>('StProse', 'st-prose', [])
