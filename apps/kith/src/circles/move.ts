import { eq, sql } from 'drizzle-orm'
import type { Env } from '../env.ts'
import { db, schema } from '../db/index.ts'
import { stagingIsSettled } from '../projection/staging.ts'
import { circleOf } from './index.ts'

/**
 * Move a table to another circle its GM runs (Jrvs, 2026-12-16: a circle is
 * one Discord server; some GMs keep a server per game, some one for every
 * game). A table made in the wrong circle, or every table a back-port put in a
 * GM's one new circle, goes to the server its game is played on.
 *
 * Only before it has anything scheduled, as with a test flag
 * (`stagingIsSettled`): once it has sessions or a poll, Kith has posted
 * them in the old circle's server, and moving would strand them there. Its
 * Discord channel, role and voice channel are the old server's, so they are
 * cleared for the new circle's own to be picked; its game is one of the old
 * circle's games, so it is cleared too. Everything else (roster, signups,
 * pages, links, words) is the table's own and goes with it.
 *
 * The caller has checked that `actor` may run both circles (`canAct`).
 */
export class MoveRefused extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MoveRefused'
  }
}

export async function moveTable(
  env: Env,
  campaignId: string,
  toCircleId: string,
  actor: string
): Promise<'moved' | 'unchanged'> {
  const d = db(env)
  const [campaign, to] = await Promise.all([
    d.select().from(schema.campaigns).where(eq(schema.campaigns.id, campaignId)).get(),
    d.select().from(schema.circles).where(eq(schema.circles.id, toCircleId)).get()
  ])
  if (!campaign || !to) throw new MoveRefused('There is no such table or circle.')
  const from = circleOf(campaign)
  if (from === to.id) return 'unchanged'
  if (await stagingIsSettled(env, { campaignId }))
    throw new MoveRefused(
      "It already has sessions or a poll posted in its circle's server, so it stays where it is."
    )
  const fromCircle = await d
    .select({ staging: schema.circles.staging })
    .from(schema.circles)
    .where(eq(schema.circles.id, from))
    .get()
  // Into or out of a test circle, it becomes what that circle is; between real circles, it keeps its own flag.
  const staging = to.staging === 1 || fromCircle?.staging === 1 ? to.staging : campaign.staging
  await d.batch([
    d
      .update(schema.campaigns)
      .set({
        circleId: to.id,
        gameId: null,
        discordChannelId: null,
        discordRoleId: null,
        discordVoiceChannelId: null,
        locationType: 'external',
        staging,
        updatedAt: sql`(unixepoch())`
      })
      .where(eq(schema.campaigns.id, campaignId)),
    d.insert(schema.auditLog).values({
      id: crypto.randomUUID(),
      actorUserId: actor,
      action: 'campaign.move',
      targetType: 'campaign',
      targetId: campaignId,
      detail: {
        // `before` and `after` make its Changes line read "move kith → den".
        before: from,
        after: to.id,
        gameId: campaign.gameId,
        discordChannelId: campaign.discordChannelId,
        discordRoleId: campaign.discordRoleId,
        discordVoiceChannelId: campaign.discordVoiceChannelId
      }
    })
  ])
  return 'moved'
}
