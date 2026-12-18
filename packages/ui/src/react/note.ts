// <Note>: <st-note> for React. Props are the element's properties; see ../note.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { NoteTone } from '../note'
import '../note'

export type { NoteTone } from '../note'

export interface NoteProps {
  readonly tone?: NoteTone | undefined
  readonly heading?: string | undefined
  readonly inline?: boolean | undefined
  readonly href?: string | undefined
}

export const Note: Wrapper<NoteProps> = wrap<NoteProps>('st-note')
