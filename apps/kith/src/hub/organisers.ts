import { and, eq, inArray, ne, notInArray } from "drizzle-orm";
import { circleOf } from "../circles/index.ts";
import { db, schema } from "../db/index.ts";
import { SETTING_KEYS, getSetting } from "../db/settings.ts";
import type { Env } from "../env.ts";
import { forgetOrganiser } from "./organiser-seen.ts";
import { type Person, defaultAvatarUrl, personFrom } from "./people.ts";

/**
 * A circle's Circle page: who runs it beside its owner. The rows are
 * `circle_organisers`; who may read or change them is `canAct` on the circle,
 * asked by the route. Each change is in the audit log. A circle always keeps
 * somebody to run it (`isAdministered`): its last organiser can't be removed.
 */
export interface CircleOrganisers {
  owner: Person | null;
  organisers: Person[];
  /** People at the circle's tables who don't run it yet: the quick picks. */
  candidates: Person[];
  /** Whether the circle's server has an organiser role, which also lets its holders run it. */
  role: boolean;
}

/** A Discord id. */
const SNOWFLAKE = /^\d{15,21}$/;

export class OrganiserRefused extends Error {
  constructor(
    readonly code: "invalid" | "conflict",
    message: string,
  ) {
    super(message);
    this.name = "OrganiserRefused";
  }
}

/** People by id: Kith's own row where it has one, a plain Discord id where it doesn't. */
async function people(env: Env, ids: string[]): Promise<Person[]> {
  if (ids.length === 0) return [];
  const rows = await db(env).select().from(schema.users).where(inArray(schema.users.discordId, ids)).all();
  return ids.map((id) => {
    const row = rows.find((r) => r.discordId === id);
    return row ? personFrom(row) : { id, name: `Discord user ${id}`, avatarUrl: defaultAvatarUrl(id) };
  });
}

export async function organisersOf(env: Env, circleId: string): Promise<CircleOrganisers> {
  const d = db(env);
  const circle = await d.select({ ownerUserId: schema.circles.ownerUserId }).from(schema.circles).where(eq(schema.circles.id, circleId)).get();
  const rows = await d
    .select({ userId: schema.circleOrganisers.userId })
    .from(schema.circleOrganisers)
    .where(eq(schema.circleOrganisers.circleId, circleId))
    .orderBy(schema.circleOrganisers.createdAt)
    .all();
  const running = [circle?.ownerUserId, ...rows.map((r) => r.userId)].filter((id): id is string => Boolean(id));

  // The circle's campaigns, read whole so a null circle still counts as the first's (circleOf).
  const campaigns = (await d.select().from(schema.campaigns).all()).filter((c) => circleOf(c) === circleId).map((c) => c.id);
  const seated = campaigns.length
    ? await d
        .selectDistinct({ userId: schema.campaignMembers.userId })
        .from(schema.campaignMembers)
        .where(
          running.length
            ? and(inArray(schema.campaignMembers.campaignId, campaigns), notInArray(schema.campaignMembers.userId, running))
            : inArray(schema.campaignMembers.campaignId, campaigns),
        )
        .all()
    : [];

  const [owner, organisers, candidates] = await Promise.all([
    circle?.ownerUserId ? people(env, [circle.ownerUserId]) : Promise.resolve([]),
    people(
      env,
      rows.map((r) => r.userId),
    ),
    people(
      env,
      seated.map((r) => r.userId),
    ),
  ]);
  return {
    owner: owner[0] ?? null,
    organisers,
    candidates: candidates.sort((a, b) => a.name.localeCompare(b.name)),
    role: Boolean(await getSetting<string>(env, SETTING_KEYS.organiserRoleId, circleId)),
  };
}

/** Lets somebody run the circle: anybody Kith knows, or any Discord id (they may not have signed in yet). */
export async function addOrganiser(env: Env, circleId: string, userId: string, actor: string): Promise<void> {
  const d = db(env);
  const known = await d.select({ id: schema.users.discordId }).from(schema.users).where(eq(schema.users.discordId, userId)).get();
  if (!known && !SNOWFLAKE.test(userId)) throw new OrganiserRefused("invalid", "That isn't a Discord id: it's a long number, from Copy User ID in Discord.");
  const circle = await d.select({ ownerUserId: schema.circles.ownerUserId }).from(schema.circles).where(eq(schema.circles.id, circleId)).get();
  if (circle?.ownerUserId === userId) return;
  const added = await d
    .insert(schema.circleOrganisers)
    .values({ circleId, userId, addedBy: actor })
    .onConflictDoNothing()
    .returning({ userId: schema.circleOrganisers.userId });
  if (added.length === 0) return;
  await audit(env, "circle.organiser.add", circleId, userId, actor);
  forgetOrganiser(circleId, userId);
}

/** Stops somebody running the circle, unless nobody would be left to. */
export async function removeOrganiser(env: Env, circleId: string, userId: string, actor: string): Promise<void> {
  const d = db(env);
  const where = and(eq(schema.circleOrganisers.circleId, circleId), eq(schema.circleOrganisers.userId, userId));
  if (!(await d.select().from(schema.circleOrganisers).where(where).get())) return;
  if (!(await administeredWithout(env, circleId, userId))) {
    throw new OrganiserRefused("conflict", "They're the last one who runs this circle: add somebody else first.");
  }
  await d.delete(schema.circleOrganisers).where(where);
  await audit(env, "circle.organiser.remove", circleId, userId, actor);
  forgetOrganiser(circleId, userId);
}

/** `isAdministered`, as it would read with this one organiser gone. */
async function administeredWithout(env: Env, circleId: string, userId: string): Promise<boolean> {
  const d = db(env);
  const circle = await d.select({ ownerUserId: schema.circles.ownerUserId }).from(schema.circles).where(eq(schema.circles.id, circleId)).get();
  if (circle?.ownerUserId) return true;
  const other = await d
    .select({ userId: schema.circleOrganisers.userId })
    .from(schema.circleOrganisers)
    .where(and(eq(schema.circleOrganisers.circleId, circleId), ne(schema.circleOrganisers.userId, userId)))
    .get();
  if (other) return true;
  return (
    Boolean(await getSetting<string>(env, SETTING_KEYS.organiserRoleId, circleId)) &&
    Boolean(await getSetting<string>(env, SETTING_KEYS.guildId, circleId))
  );
}

async function audit(env: Env, action: string, circleId: string, userId: string, actor: string) {
  await db(env)
    .insert(schema.auditLog)
    .values({ id: crypto.randomUUID(), actorUserId: actor, action, targetType: "circle", targetId: circleId, detail: { userId } });
}
