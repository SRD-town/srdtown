// <PackEditor>: <st-pack-editor> for React. Props are the element's properties; see ../pack-editor.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { PackEditorStatus } from '../pack-editor'
import '../pack-editor'

export type { PackEditorStatus } from '../pack-editor'

export interface PackEditorProps {
  readonly status?: PackEditorStatus
  readonly refusals?: readonly string[]
}

export const PackEditor: Wrapper<PackEditorProps> = wrap<PackEditorProps>('st-pack-editor')
