import { and, eq, inArray, ne, sql } from 'drizzle-orm'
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
 * pages, links) is the table's own and goes with it, and the rows that name
 * their circle beside the table's (its words, its surveys) move with it.
 *
 * Not while somebody signed up to it is still at the old server's door
 * (asked, or turned away): their place is held or given back by that door
 * (`isProvisional`), which is per circle, so the move would wave them in.
 * Settle the door first, or move it before anybody signs up.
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
  const waiting = await d
    .select({ userId: schema.signups.userId })
    .from(schema.signups)
    .innerJoin(
      schema.serverRequests,
      and(
        eq(schema.serverRequests.userId, schema.signups.userId),
        eq(schema.serverRequests.circleId, from),
        inArray(schema.serverRequests.state, ['pending', 'declined'])
      )
    )
    .where(
      and(
        eq(schema.signups.targetType, 'campaign_forming'),
        eq(schema.signups.targetId, campaignId),
        ne(schema.signups.state, 'out')
      )
    )
    .get()
  if (waiting)
    throw new MoveRefused(
      "Somebody signed up to it is still waiting to be let into its circle's server. Settle that first."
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
    // Its page's words and its surveys name their circle too (`A row knows its circle`).
    d
      .update(schema.words)
      .set({ circleId: to.id })
      .where(and(eq(schema.words.collection, 'games'), eq(schema.words.slug, campaignId))),
    d
      .update(schema.surveys)
      .set({ circleId: to.id })
      .where(eq(schema.surveys.campaignId, campaignId)),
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
