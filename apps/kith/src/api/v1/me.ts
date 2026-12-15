import { and, eq, inArray, isNotNull } from 'drizzle-orm'
import type { Env } from '../../env.ts'
import { db, schema } from '../../db/index.ts'
import { SETTING_KEYS, SETTING_DEFAULTS, settingOr } from '../../db/settings.ts'
import { HOME_CIRCLE, circleOf } from '../../circles/index.ts'
import { organiserSeenIn, roleSeenNow } from '../../hub/organiser-seen.ts'
import { personFrom } from '../../hub/people.ts'
import { visitedCircles } from '../../circles/visits.ts'
import type { Circle, CircleRole, Me } from './schemas.ts'

/**
 * Who the viewer is and the circles they belong to: the ones they own or
 * organise (by Kith's word or their server's organiser role), the ones whose
 * tables they sit at or are signed up to, and the home circle, whose server
 * everybody who signs in is let into.
 *
 * Undefined for somebody Kith has no row for: a cookie outliving its account.
 */
export async function meFor(
  env: Env,
  userId: string,
  keepAlive?: (work: Promise<unknown>) => void
): Promise<Me | undefined> {
  const d = db(env)
  const user = await d.select().from(schema.users).where(eq(schema.users.discordId, userId)).get()
  if (!user) return undefined

  const tied = await tiedCircleIds(env, userId)
  const byRole = new Set(await roleCircles(env, userId, id => !tied.has(id), keepAlive))
  const ids = [...tied, ...byRole]
  const rows = await d.select().from(schema.circles).where(inArray(schema.circles.id, ids)).all()
  const sorted = rows.sort((a, b) => a.name.localeCompare(b.name))
  // A circle found by its role alone is run by its role: no second lookup that could answer otherwise.
  const circles = await Promise.all(
    sorted.map(row => circleView(env, row, userId, byRole.has(row.id) ? 'organiser' : undefined))
  )
  return { user: personFrom(user), circles }
}

/** One circle as the viewer sees it, or undefined when it isn't theirs or they have no account. */
export async function circleFor(
  env: Env,
  circleId: string,
  userId: string,
  keepAlive?: (work: Promise<unknown>) => void
): Promise<Circle | undefined> {
  const d = db(env)
  if (
    !(await d
      .select({ id: schema.users.discordId })
      .from(schema.users)
      .where(eq(schema.users.discordId, userId))
      .get())
  ) {
    return undefined
  }
  const row = await d.select().from(schema.circles).where(eq(schema.circles.id, circleId)).get()
  if (!row) return undefined
  if ((await tiedCircleIds(env, userId)).has(circleId)) return circleView(env, row, userId)
  // No tie Kith stores: only this circle's role is asked, and waited for, since it was asked for by name.
  return (await organiserSeenIn(env, userId, circleId, keepAlive))
    ? circleView(env, row, userId, 'organiser')
    : undefined
}

async function circleView(
  env: Env,
  row: typeof schema.circles.$inferSelect,
  userId: string,
  known?: CircleRole
): Promise<Circle> {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    timezone: await settingOr(
      env,
      SETTING_KEYS.timezone,
      SETTING_DEFAULTS[SETTING_KEYS.timezone],
      row.id
    ),
    role: known ?? (await roleIn(env, row, userId)),
    staging: row.staging === 1,
    connected: row.guildId !== null
  }
}

/**
 * Owner, organiser or member. The organiser answer is the site's own
 * (`organiserSeenIn`: Kith's rows fresh, the server's role remembered for a
 * minute), so a page and `/v1` never disagree; a Discord failure reads as member.
 */
async function roleIn(
  env: Env,
  row: typeof schema.circles.$inferSelect,
  userId: string
): Promise<CircleRole> {
  if (row.ownerUserId === userId) return 'owner'
  return (await organiserSeenIn(env, userId, row.id)) ? 'organiser' : 'member'
}

/** The circles somebody has a tie to that Kith stores: owned, organised, a seat, a signup, and the home circle. */
export async function tiedCircleIds(env: Env, userId: string): Promise<Set<string>> {
  const d = db(env)
  const [owned, organised, seats, signups] = await Promise.all([
    d
      .select({ id: schema.circles.id })
      .from(schema.circles)
      .where(eq(schema.circles.ownerUserId, userId))
      .all(),
    d
      .select({ id: schema.circleOrganisers.circleId })
      .from(schema.circleOrganisers)
      .where(eq(schema.circleOrganisers.userId, userId))
      .all(),
    d
      .select({ circleId: schema.campaigns.circleId })
      .from(schema.campaignMembers)
      .innerJoin(schema.campaigns, eq(schema.campaignMembers.campaignId, schema.campaigns.id))
      .where(eq(schema.campaignMembers.userId, userId))
      .all(),
    signupCircles(env, userId)
  ])
  return new Set([
    HOME_CIRCLE,
    ...owned.map(r => r.id),
    ...organised.map(r => r.id),
    ...seats.map(circleOf),
    ...signups
  ])
}

/**
 * Of the circles asked about, the ones somebody runs through their server's
 * organiser role alone: a role holder with no seat there still finds the
 * circle (and its Circle page). Only circles with a server and a role are
 * asked, and none is waited for: each answer is the last one (`roleSeenNow`,
 * refreshed behind it once a minute old), or "no" until the first lookup
 * lands, so one slow server never holds anybody's dashboard up. That is a
 * guild-member fetch per such circle per person a minute while they use the
 * site, and only for the servers Kith has seen them in (`circle_visits`,
 * src/circles/visits.ts): with the bot in many servers, never all of them.
 */
async function roleCircles(
  env: Env,
  userId: string,
  asked: (circleId: string) => boolean,
  keepAlive?: (work: Promise<unknown>) => void
): Promise<string[]> {
  const visited = await visitedCircles(env, userId)
  if (visited.size === 0) return []
  const withRole = await db(env)
    .select({ id: schema.circles.id })
    .from(schema.circles)
    .innerJoin(schema.circleSettings, eq(schema.circleSettings.circleId, schema.circles.id))
    .where(
      and(
        eq(schema.circleSettings.key, SETTING_KEYS.organiserRoleId),
        isNotNull(schema.circles.guildId),
        inArray(schema.circles.id, [...visited])
      )
    )
    .all()
  return withRole
    .map(r => r.id)
    .filter(asked)
    .filter(id => roleSeenNow(env, userId, id, keepAlive))
}

/** The circles of the forming campaigns somebody is signed up to. */
async function signupCircles(env: Env, userId: string): Promise<string[]> {
  const d = db(env)
  const rows = await d
    .select({ type: schema.signups.targetType, id: schema.signups.targetId })
    .from(schema.signups)
    .where(eq(schema.signups.userId, userId))
    .all()
  const campaignIds = rows.filter(r => r.type === 'campaign_forming').map(r => r.id)
  if (campaignIds.length === 0) return []
  const campaigns = await d
    .select({ circleId: schema.campaigns.circleId })
    .from(schema.campaigns)
    .where(inArray(schema.campaigns.id, campaignIds))
    .all()
  return campaigns.map(circleOf)
}
