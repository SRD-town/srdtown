// <PackEditor>: <st-pack-editor> for React. Props are the element's properties; see ../pack-editor.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { PackEditorStatus } from '../pack-editor'
import '../pack-editor'

export type { PackEditorStatus } from '../pack-editor'

export interface PackEditorProps {
  readonly status?: PackEditorStatus | undefined
  readonly refusals?: readonly string[] | undefined
}

export const PackEditor: Wrapper<PackEditorProps> = wrap<PackEditorProps>('st-pack-editor')
