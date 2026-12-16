// <PackEditor>: <st-pack-editor> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { PackEditorStatus } from '../pack-editor'
import '../pack-editor'

export type PackEditorProps = {
  readonly status?: PackEditorStatus
  readonly refusals?: readonly string[]
}

export const PackEditor: VueWrapper<PackEditorProps> = wrapVue<PackEditorProps>(
  'StPackEditor',
  'st-pack-editor',
  ['status', 'refusals']
)
