import { and, eq, gte, isNull, sql } from 'drizzle-orm'
import type { Env } from '../env.ts'
import { db, schema } from '../db/index.ts'
import { putMember } from './roster-write.ts'
import { circleIsStaging } from '../projection/staging.ts'
import { circleOf } from '../circles/index.ts'

/**
 * A table's invite link: `kith.town/invite/<code>`. Whoever runs the table
 * copies it from its Roster tab; whoever opens it, signed in with Discord,
 * takes a player's seat, with no one to approve them, as a link shared by
 * hand is that approval. One live code per table (`campaign_invites_live`),
 * minted on the first ask; a new one revokes the old, and nobody seated is
 * taken off.
 */

/** 16 random bytes, base64url: 22 characters nobody guesses. */
export function mintCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

/** What a code looks like, so a malformed one is refused before any read. */
export const INVITE_CODE = /^[A-Za-z0-9_-]{16,64}$/

/** The table's live invite code, minted on the first ask. */
export async function inviteOf(env: Env, campaignId: string, actor: string): Promise<string> {
  const live = await liveCode(env, campaignId)
  if (live) return live
  const code = mintCode()
  const d = db(env)
  // Two asks at once: the unique index keeps one, and both read it back.
  const [inserted] = await d.batch([
    d.insert(schema.campaignInvites).values({ code, campaignId }).onConflictDoNothing().returning(),
    d.insert(schema.auditLog).values({
      id: crypto.randomUUID(),
      actorUserId: actor,
      action: 'invite.mint',
      targetType: 'campaign',
      targetId: campaignId,
      detail: {}
    })
  ])
  if (inserted.length > 0) return code
  const kept = await liveCode(env, campaignId)
  if (!kept) throw new Error(`no invite kept for ${campaignId}`)
  return kept
}

/** A new invite code for the table: the old one stops working, and everybody seated stays. */
export async function resetInvite(env: Env, campaignId: string, actor: string): Promise<string> {
  const code = mintCode()
  const d = db(env)
  await d.batch([
    d
      .update(schema.campaignInvites)
      .set({ revokedAt: Math.floor(Date.now() / 1000) })
      .where(
        and(
          eq(schema.campaignInvites.campaignId, campaignId),
          isNull(schema.campaignInvites.revokedAt)
        )
      ),
    d.insert(schema.campaignInvites).values({ code, campaignId }),
    d.insert(schema.auditLog).values({
      id: crypto.randomUUID(),
      actorUserId: actor,
      action: 'invite.reset',
      targetType: 'campaign',
      targetId: campaignId,
      detail: {}
    })
  ])
  return code
}

async function liveCode(env: Env, campaignId: string): Promise<string | undefined> {
  const row = await db(env)
    .select({ code: schema.campaignInvites.code })
    .from(schema.campaignInvites)
    .where(
      and(
        eq(schema.campaignInvites.campaignId, campaignId),
        isNull(schema.campaignInvites.revokedAt)
      )
    )
    .get()
  return row?.code
}

/**
 * Whether a table may have an invite link: one Kith runs, and not a test (its
 * own flag or its circle's), since a test table is organisers-only.
 */
export async function takesInvites(
  env: Env,
  campaign: { kind: string; staging: number; circleId: string | null }
): Promise<boolean> {
  if (campaign.kind !== 'run' || campaign.staging === 1) return false
  return !(await circleIsStaging(env, circleOf(campaign)))
}

/** What an invite opens onto, or why it opens onto nothing. */
export type InviteTarget =
  | { ok: true; campaign: { id: string; name: string }; gm: string | null; mintedAt: number }
  | { ok: false; why: Refusal }

/** Why an invite seats nobody: see `INVITE_REFUSALS`. */
export type Refusal = 'unknown' | 'revoked' | 'ended' | 'full' | 'removed'

/** The table a code seats people at, as its page shows it before anybody joins. */
export async function inviteTarget(env: Env, code: string): Promise<InviteTarget> {
  if (!INVITE_CODE.test(code)) return { ok: false, why: 'unknown' }
  const d = db(env)
  const row = await d
    .select({
      revokedAt: schema.campaignInvites.revokedAt,
      mintedAt: schema.campaignInvites.createdAt,
      id: schema.campaigns.id,
      name: schema.campaigns.name,
      state: schema.campaigns.state,
      kind: schema.campaigns.kind,
      staging: schema.campaigns.staging,
      circleId: schema.campaigns.circleId
    })
    .from(schema.campaignInvites)
    .innerJoin(schema.campaigns, eq(schema.campaigns.id, schema.campaignInvites.campaignId))
    .where(eq(schema.campaignInvites.code, code))
    .get()
  // To anybody holding its link, a test table, or one Kith doesn't run, isn't there.
  if (!row || !(await takesInvites(env, row))) return { ok: false, why: 'unknown' }
  if (row.revokedAt !== null) return { ok: false, why: 'revoked' }
  if (row.state === 'CONCLUDED') return { ok: false, why: 'ended' }
  const gm = await d
    .select({ username: schema.users.username, globalName: schema.users.globalName })
    .from(schema.campaignMembers)
    .innerJoin(schema.users, eq(schema.users.discordId, schema.campaignMembers.userId))
    .where(
      and(eq(schema.campaignMembers.campaignId, row.id), eq(schema.campaignMembers.role, 'gm'))
    )
    .orderBy(schema.campaignMembers.joinedAt)
    .get()
  return {
    ok: true,
    campaign: { id: row.id, name: row.name },
    gm: gm ? (gm.globalName ?? gm.username ?? null) : null,
    mintedAt: row.mintedAt
  }
}

/** What following an invite did: seated now, or already on the table (as GM, player or ghost). */
export type Redeemed =
  | { ok: true; campaignId: string; seated: boolean }
  | { ok: false; why: Refusal }

/**
 * Seat `userId` as a player at the invite's table. Somebody already on it
 * keeps their seat as it is: a GM stays GM, and a ghost stays a ghost until
 * whoever runs the table brings them back. Nobody is seated past the table's
 * capacity, and nobody taken off since this link was made puts themselves
 * back with it. The roster change and its audit row land together, through
 * `putMember`.
 */
export async function redeemInvite(env: Env, code: string, userId: string): Promise<Redeemed> {
  const target = await inviteTarget(env, code)
  if (!target.ok) return target
  const campaignId = target.campaign.id
  const d = db(env)
  const seat = await d
    .select({ role: schema.campaignMembers.role })
    .from(schema.campaignMembers)
    .where(
      and(
        eq(schema.campaignMembers.campaignId, campaignId),
        eq(schema.campaignMembers.userId, userId)
      )
    )
    .get()
  if (seat) return { ok: true, campaignId, seated: false }
  const removed = await d
    .select({ id: schema.auditLog.id })
    .from(schema.auditLog)
    .where(
      and(
        eq(schema.auditLog.targetType, 'campaign'),
        eq(schema.auditLog.targetId, campaignId),
        eq(schema.auditLog.action, 'member.remove'),
        gte(schema.auditLog.createdAt, target.mintedAt),
        sql`json_extract(${schema.auditLog.detail}, '$.userId') = ${userId}`
      )
    )
    .get()
  if (removed) return { ok: false, why: 'removed' }
  const campaign = await d
    .select({ capacity: schema.campaigns.capacity })
    .from(schema.campaigns)
    .where(eq(schema.campaigns.id, campaignId))
    .get()
  if (campaign?.capacity != null) {
    const players = await d
      .select({ n: sql<number>`count(*)` })
      .from(schema.campaignMembers)
      .where(
        and(
          eq(schema.campaignMembers.campaignId, campaignId),
          eq(schema.campaignMembers.role, 'player'),
          eq(schema.campaignMembers.ghost, 0)
        )
      )
      .get()
    if ((players?.n ?? 0) >= campaign.capacity) return { ok: false, why: 'full' }
  }
  await putMember(env, campaignId, { userId, role: 'player' }, userId)
  return { ok: true, campaignId, seated: true }
}

/** Each refusal in a player's words. */
export const INVITE_REFUSALS = {
  unknown: 'That invite link isn’t one Kith knows. Ask whoever runs the table for theirs.',
  revoked: 'That invite link was replaced. Ask whoever runs the table for the new one.',
  ended: 'That table has ended, so it isn’t taking players.',
  full: 'That table is full. Ask whoever runs it whether a seat opens up.',
  removed: 'You were taken off that table. Ask whoever runs it if you’d like back on.'
} as const
