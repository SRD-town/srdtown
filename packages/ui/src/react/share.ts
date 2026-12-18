// <Share>: <st-share> for React. Props are the element's properties; see ../share.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { ShareChoice, ShareVisibility, StShareChangeEvent } from '../share'
import '../share'

export type { ShareChoice, ShareVisibility, StShareChangeEvent } from '../share'

export interface ShareProps {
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
  readonly onStChange?: ((event: StShareChangeEvent) => void) | undefined
}

export const Share: Wrapper<ShareProps> = wrap<ShareProps>('st-share', {
  onStChange: 'st-change'
})
