// <Confirm>: <st-confirm> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../confirm'

export type ConfirmProps = {
  readonly open?: boolean | undefined
  readonly heading?: string | undefined
  readonly message?: string | undefined
  readonly confirmLabel?: string | undefined
  readonly cancelLabel?: string | undefined
  readonly danger?: boolean | undefined
}

export const Confirm: VueWrapper<ConfirmProps> = wrapVue<ConfirmProps>('StConfirm', 'st-confirm', [
  'open',
  'heading',
  'message',
  'confirmLabel',
  'cancelLabel',
  'danger'
])
