// <Share>: <st-share> for React. Props are the element's properties; see ../share.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { ShareChoice, ShareVisibility, StShareChangeEvent } from '../share'
import '../share'

export type { ShareChoice, ShareVisibility, StShareChangeEvent } from '../share'

export interface ShareProps {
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
  readonly onStChange?: (event: StShareChangeEvent) => void
}

export const Share: Wrapper<ShareProps> = wrap<ShareProps>('st-share', { onStChange: 'st-change' })
