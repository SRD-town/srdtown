// <DiscordReply>: <st-discord-reply> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { DiscordReplySample } from '../discord-reply'
import '../discord-reply'

export type DiscordReplyProps = {
  readonly reply?: DiscordReplySample | undefined
  readonly label?: string | undefined
  readonly author?: string | undefined
  readonly avatar?: string | undefined
  readonly tag?: string | undefined
}

export const DiscordReply: VueWrapper<DiscordReplyProps> = wrapVue<DiscordReplyProps>(
  'StDiscordReply',
  'st-discord-reply',
  ['reply', 'label', 'author', 'avatar', 'tag']
)
