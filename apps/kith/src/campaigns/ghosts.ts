import { and, eq, inArray, isNull } from 'drizzle-orm'
import type { Env } from '../env.ts'
import { db, schema } from '../db/index.ts'
import { discordFetch } from '../discord/rest.ts'

/**
 * Ghosts: people who hold a seat at a table, and usually its Discord role, but
 * no longer play there. An old player, or a bot (Jrvs, 2026-12-15).
 *
 * A ghost is a flag on the roster row (`campaign_members.ghost`), so somebody
 * can be a ghost at one table and a player at another. Everything that reaches
 * a table's people (attendance and its counts, "who's coming", reminders, the
 * player DMs for day-of posts, polls and recaps, surveys, date polls and their
 * roster sizes, the Record tab, the public seats) reads the roster without
 * them: `rosterOf` in `roster.ts`, or `notGhost` below for a query of its own.
 * Whoever runs the table still sees them, under Ghosts, and can bring them back.
 */
export const notGhost = eq(schema.campaignMembers.ghost, 0)

/** How many unknown accounts one call asks Discord about, so a big roster can't stall a page. */
const ASK_AT_MOST = 10

interface DiscordUser {
  id: string
  bot?: boolean
}

/**
 * Asks Discord whether any of these people is a bot, for those Kith has never
 * asked about, and makes each bot a ghost on every table it sits at. Asked once
 * per person (`users.bot` remembers the answer), so a GM who brings a bot back
 * from Ghosts is not overruled the next time the page loads. A refusal or an
 * outage leaves the answer unknown, to be asked again next time.
 */
export async function learnBots(env: Env, userIds: string[]): Promise<void> {
  if (userIds.length === 0 || !env.DISCORD_BOT_TOKEN) return
  const d = db(env)
  const unknown = await d
    .select({ id: schema.users.discordId })
    .from(schema.users)
    .where(and(inArray(schema.users.discordId, [...new Set(userIds)]), isNull(schema.users.bot)))
    .limit(ASK_AT_MOST)
    .all()

  for (const { id } of unknown) {
    let user: DiscordUser
    try {
      user = await discordFetch<DiscordUser>(env, `/users/${id}`)
    } catch (error) {
      console.warn("Kith.town couldn't ask Discord whether this account is a bot", id, error)
      continue
    }
    const bot = user.bot === true ? 1 : 0
    const seats = d
      .update(schema.campaignMembers)
      .set({ ghost: 1 })
      // A GM is never a ghost (`putMember`): a bot seated as GM stays one.
      .where(and(eq(schema.campaignMembers.userId, id), eq(schema.campaignMembers.role, 'player')))
    await d.batch([
      d.update(schema.users).set({ bot }).where(eq(schema.users.discordId, id)),
      ...(bot ? [seats] : [])
    ])
  }
}
