// <Note>: <st-note> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { NoteTone } from '../note'
import '../note'

export type NoteProps = {
  readonly tone?: NoteTone | undefined
  readonly heading?: string | undefined
  readonly inline?: boolean | undefined
  readonly href?: string | undefined
}

export const Note: VueWrapper<NoteProps> = wrapVue<NoteProps>('StNote', 'st-note', [
  'tone',
  'heading',
  'inline',
  'href'
])
