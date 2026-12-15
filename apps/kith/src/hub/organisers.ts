import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { FIRST_CIRCLE_ID } from '../circles/index.ts'
import { db, schema } from '../db/index.ts'
import { SETTING_KEYS, getSetting } from '../db/settings.ts'
import type { Env } from '../env.ts'
import { type Person, defaultAvatarUrl, personFrom } from './people.ts'

/**
 * A circle's Circle page: who runs it beside its owner. The rows are
 * `circle_organisers`; who may read or change them is `canAct` on the circle,
 * asked by the route. Each change is in the audit log. A circle always keeps
 * somebody Kith names to run it: with no owner, its last organiser can't be
 * removed, whatever its server's role (nobody may hold that).
 */
export interface CircleOrganisers {
  owner: Person | null
  organisers: Person[]
  /** People at the circle's tables who don't run it yet: the quick picks. */
  candidates: Person[]
  /** Whether the circle's server has an organiser role (and a server to read it in), which also lets its holders run it. */
  role: boolean
}

/** A Discord id. */
const SNOWFLAKE = /^\d{15,21}$/

export class OrganiserRefused extends Error {
  constructor(
    readonly code: 'invalid' | 'conflict',
    message: string
  ) {
    super(message)
    this.name = 'OrganiserRefused'
  }
}

/** People by id: Kith's own row where it has one, a plain Discord id where it doesn't. */
async function people(env: Env, ids: string[]): Promise<Person[]> {
  if (ids.length === 0) return []
  // D1 binds at most 100 values a statement, and a circle can be bigger.
  const rows: (typeof schema.users.$inferSelect)[] = []
  for (let i = 0; i < ids.length; i += 90) {
    rows.push(
      ...(await db(env)
        .select()
        .from(schema.users)
        .where(inArray(schema.users.discordId, ids.slice(i, i + 90)))
        .all())
    )
  }
  const byId = new Map(rows.map(r => [r.discordId, r]))
  return ids.map(id => {
    const row = byId.get(id)
    return row
      ? personFrom(row)
      : { id, name: `Discord user ${id}`, avatarUrl: defaultAvatarUrl(id) }
  })
}

export async function organisersOf(env: Env, circleId: string): Promise<CircleOrganisers> {
  const d = db(env)
  const circle = await d
    .select({ ownerUserId: schema.circles.ownerUserId })
    .from(schema.circles)
    .where(eq(schema.circles.id, circleId))
    .get()
  const rows = await d
    .select({ userId: schema.circleOrganisers.userId })
    .from(schema.circleOrganisers)
    .where(eq(schema.circleOrganisers.circleId, circleId))
    .orderBy(schema.circleOrganisers.createdAt)
    .all()
  const running = [circle?.ownerUserId, ...rows.map(r => r.userId)].filter((id): id is string =>
    Boolean(id)
  )

  // Everybody seated at the circle's tables, by a join rather than a list of
  // ids (D1 binds at most 100 values). A campaign with no circle is the first's (circleOf).
  const inCircle =
    circleId === FIRST_CIRCLE_ID
      ? or(eq(schema.campaigns.circleId, circleId), isNull(schema.campaigns.circleId))
      : eq(schema.campaigns.circleId, circleId)
  const seated = (
    await d
      .selectDistinct({ userId: schema.campaignMembers.userId })
      .from(schema.campaignMembers)
      .innerJoin(schema.campaigns, eq(schema.campaignMembers.campaignId, schema.campaigns.id))
      .where(inCircle)
      .all()
  ).filter(r => !running.includes(r.userId))

  const [owner, organisers, candidates] = await Promise.all([
    circle?.ownerUserId ? people(env, [circle.ownerUserId]) : Promise.resolve([]),
    people(
      env,
      // An organiser who has since become its owner shows once, as its owner.
      rows.map(r => r.userId).filter(userId => userId !== circle?.ownerUserId)
    ),
    people(
      env,
      seated.map(r => r.userId)
    )
  ])
  return {
    owner: owner[0] ?? null,
    organisers,
    candidates: candidates.sort((a, b) => a.name.localeCompare(b.name)),
    role: await roleCounts(env, circleId)
  }
}

/** Lets somebody run the circle: anybody Kith knows, or any Discord id (they may not have signed in yet). */
export async function addOrganiser(
  env: Env,
  circleId: string,
  userId: string,
  actor: string
): Promise<void> {
  const d = db(env)
  const known = await d
    .select({ id: schema.users.discordId })
    .from(schema.users)
    .where(eq(schema.users.discordId, userId))
    .get()
  if (!known && !SNOWFLAKE.test(userId))
    throw new OrganiserRefused(
      'invalid',
      "That isn't a Discord id: it's a long number, from Copy User ID in Discord."
    )
  const circle = await d
    .select({ ownerUserId: schema.circles.ownerUserId })
    .from(schema.circles)
    .where(eq(schema.circles.id, circleId))
    .get()
  if (circle?.ownerUserId === userId) return
  // The change and its audit row commit together, or not at all. Nothing is
  // remembered to forget: the site reads Kith's organisers fresh (organiser-seen.ts).
  await d.batch([
    d
      .insert(schema.circleOrganisers)
      .values({ circleId, userId, addedBy: actor })
      .onConflictDoNothing(),
    audited(env, 'circle.organiser.add', circleId, userId, actor)
  ])
}

/** Stops somebody running the circle, unless no owner or other organiser would be left. */
export async function removeOrganiser(
  env: Env,
  circleId: string,
  userId: string,
  actor: string
): Promise<void> {
  const d = db(env)
  const where = and(
    eq(schema.circleOrganisers.circleId, circleId),
    eq(schema.circleOrganisers.userId, userId)
  )
  if (!(await d.select().from(schema.circleOrganisers).where(where).get())) return
  // One statement decides and deletes, so two organisers removing each other at
  // once can't both pass: the row goes only while an owner or another organiser
  // Kith keeps is left. A server role doesn't count here, since nobody may hold it.
  const leftToRun = sql`(exists (select 1 from circles where id = ${circleId} and owner_user_id is not null)
    or exists (select 1 from circle_organisers where circle_id = ${circleId} and user_id <> ${userId}))`
  // The change and its audit row commit together, or not at all.
  await d.batch([
    d.delete(schema.circleOrganisers).where(and(where, leftToRun)),
    audited(env, 'circle.organiser.remove', circleId, userId, actor)
  ])
  if (await d.select().from(schema.circleOrganisers).where(where).get()) {
    throw new OrganiserRefused(
      'conflict',
      "They're the last one who runs this circle: add somebody else first."
    )
  }
}

/** Whether the circle's server role lets its holders run it: a role, and a server to read it in (`isAdministered`). */
async function roleCounts(env: Env, circleId: string): Promise<boolean> {
  return (
    Boolean(await getSetting<string>(env, SETTING_KEYS.organiserRoleId, circleId)) &&
    Boolean(await getSetting<string>(env, SETTING_KEYS.guildId, circleId))
  )
}

/** The audit row for the statement before it in a batch: written only when that statement changed a row. */
function audited(env: Env, action: string, circleId: string, userId: string, actor: string) {
  const d = db(env)
  return d.insert(schema.auditLog).select(
    d
      .select({
        id: sql<string>`${crypto.randomUUID()}`.as('id'),
        actorUserId: sql<string>`${actor}`.as('actor_user_id'),
        action: sql<string>`${action}`.as('action'),
        targetType: sql<string>`'circle'`.as('target_type'),
        targetId: schema.circles.id,
        detail: sql<string>`${JSON.stringify({ userId })}`.as('detail'),
        createdAt: sql<number>`(unixepoch())`.as('created_at')
      })
      .from(schema.circles)
      .where(and(eq(schema.circles.id, circleId), sql`changes() > 0`))
  )
}
