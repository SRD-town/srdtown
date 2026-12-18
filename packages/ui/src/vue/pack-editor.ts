// <PackEditor>: <st-pack-editor> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { PackEditorStatus } from '../pack-editor'
import '../pack-editor'

export type PackEditorProps = {
  readonly status?: PackEditorStatus | undefined
  readonly refusals?: readonly string[] | undefined
}

export const PackEditor: VueWrapper<PackEditorProps> = wrapVue<PackEditorProps>(
  'StPackEditor',
  'st-pack-editor',
  ['status', 'refusals']
)
