/**
 * The two kinds of person Kith keys its rows by. Somebody who signed in with
 * Discord is their Discord id. Somebody who signed in without one (by email or
 * Google) is `account:` and their sign-in account's id: the kit's stand-in
 * (`Identity.discordId`), which no Discord id can equal. Discord never hears of
 * a stand-in: `discord/rest.ts` refuses to name one to Discord, and a post
 * names them in words (`mention`).
 *
 * No imports, so the scripts that use `discord/rest.ts` can load it.
 */

export const STAND_IN = 'account:'

/** Whether the person is a stand-in: Discord never hears of them. */
export const isStandIn = (person: string): boolean => person.startsWith(STAND_IN)

/**
 * How a Discord post names a person: a mention for somebody on Discord, their
 * name in bold for a stand-in (a mention of them would print as raw text).
 */
export function mention(person: string, name?: string | null): string {
  return isStandIn(person) ? `**${plainName(name)}**` : `<@${person}>`
}

/**
 * A name somebody typed, safe inside a post: one line, its markdown and link
 * brackets and colons escaped, so it can't open a line or a link of its own.
 */
export function plainName(name?: string | null): string {
  const line = (name ?? '').replace(/\s+/g, ' ').trim()
  // The markdown `escapeMarkdown` escapes, and link brackets, block marks
  // and colons too, in one pass.
  return line ? line.replace(/([*_`~|\\[\]<>#:-])/g, '\\$1') : 'Someone'
}

/**
 * What stands for a person's name when Kith has none cached: a mention, which
 * Discord renders as their name, or a plain word for a stand-in.
 */
export function unnamed(person: string): string {
  return isStandIn(person) ? 'Someone' : `<@${person}>`
}
