// <DiscordReply>: <st-discord-reply> for React. Props are the element's properties; see ../discord-reply.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { DiscordReplySample } from '../discord-reply'
import '../discord-reply'

export type { DiscordReplySample, DiscordReplyBlock, DiscordReplyButton } from '../discord-reply'

export interface DiscordReplyProps {
  readonly reply?: DiscordReplySample | undefined
  readonly label?: string | undefined
  readonly author?: string | undefined
  readonly avatar?: string | undefined
  readonly tag?: string | undefined
}

export const DiscordReply: Wrapper<DiscordReplyProps> = wrap<DiscordReplyProps>('st-discord-reply')
