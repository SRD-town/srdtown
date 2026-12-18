// <Share>: <st-share> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { ShareChoice, ShareVisibility } from '../share'
import '../share'

export type ShareProps = {
  readonly value?: ShareVisibility | '' | undefined
  readonly choices?: readonly ShareChoice[] | undefined
  readonly url?: string | undefined
  readonly name?: string | undefined
  readonly disabled?: boolean | undefined
  readonly linkValue?: ShareVisibility | undefined
  readonly legend?: string | undefined
  readonly urlLabel?: string | undefined
  readonly copyLabel?: string | undefined
  readonly copyText?: string | undefined
  readonly copiedText?: string | undefined
  readonly copyFailed?: string | undefined
  readonly writeText?: ((text: string) => Promise<void>) | undefined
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
