// <Share>: <st-share> for Vue. Props are the element's properties; listen with `@st-change`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { ShareChoice, ShareVisibility } from '../share'
import '../share'

export type ShareProps = {
  readonly value?: ShareVisibility | ''
  readonly choices?: readonly ShareChoice[]
  readonly url?: string
  readonly name?: string
  readonly disabled?: boolean
  readonly linkValue?: ShareVisibility
  readonly legend?: string
  readonly urlLabel?: string
  readonly copyLabel?: string
  readonly copyText?: string
  readonly copiedText?: string
  readonly copyFailed?: string
  readonly writeText?: (text: string) => Promise<void>
}

export const Share: VueWrapper<ShareProps> = wrapVue<ShareProps>('StShare', 'st-share', [
  'value',
  'choices',
  'url',
  'name',
  'disabled',
  'linkValue',
  'legend',
  'urlLabel',
  'copyLabel',
  'copyText',
  'copiedText',
  'copyFailed',
  'writeText'
])
