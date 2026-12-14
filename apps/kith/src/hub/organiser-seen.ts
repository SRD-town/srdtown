import type { Env } from "../env.ts";
import { canAct, holdsCircleRole } from "./visibility.ts";

/**
 * The site's organiser flag, per circle and person.
 *
 * What Kith stores (a circle's owner and its organisers) is read fresh every
 * time: it is two D1 reads, and a change made on the Circle page has to show on
 * every isolate at once, not only the one that made it. Only the server's
 * organiser role, which is a guild-member fetch, is remembered for a minute,
 * since one page load asks three or four times. The flag only decides what the
 * site *shows* (hidden listings, edit buttons); every organiser *write* goes
 * through its own gate, which still reads the role fresh on every request.
 *
 * One lookup per circle and person is ever in flight here: a request that
 * stops waiting leaves it running to fill the memory, rather than queueing
 * another behind it in the guild's governor.
 */
const ROLE_TTL_MS = 60_000;
/** How long a page waits for Discord before reading the role as "no" for that one request. */
const ROLE_WAIT_MS = 3_000;
/** How long past fresh an answer may still be served while a refresh runs; older, it is waited for afresh. */
const ROLE_STALE_MS = 5 * 60_000;
/** A lookup older than this is taken as lost (its request ended under it) and another may start. */
const LOOKUP_LOST_MS = 10_000;
/** Past this many remembered answers, the oldest go: the memory never grows without bound. */
const MAX_REMEMBERED = 5_000;
const roleSeen = new Map<string, { value: boolean; fresh: number }>();
const inFlight = new Map<string, { lookup: Promise<boolean>; started: number }>();

/**
 * The role, asked once however many requests want it. A circle with no role
 * or server asked nothing and is not remembered, so setting one takes effect
 * at once; a failure is "no" for that request and is not remembered either.
 */
function lookUpRole(env: Env, userId: string, circleId: string, keepAlive?: (work: Promise<unknown>) => void): Promise<boolean> {
  const key = `${circleId}:${userId}`;
  const running = inFlight.get(key);
  if (running && Date.now() - running.started < LOOKUP_LOST_MS) return running.lookup;
  const lookup: Promise<boolean> = holdsCircleRole(env, circleId, userId)
    .then((held) => {
      // A lookup another has replaced (taken as lost) never overwrites the newer answer.
      if (inFlight.get(key)?.lookup === lookup) {
        if (held !== undefined) remember(key, held);
        else roleSeen.delete(key);
      }
      return held ?? false;
    })
    .catch((error: unknown) => {
      console.warn("organiser role check failed on the site", circleId, error);
      // A failure is "no": the last answer is not served on while Discord can't confirm it.
      if (inFlight.get(key)?.lookup === lookup) roleSeen.delete(key);
      return false;
    })
    .finally(() => {
      if (inFlight.get(key)?.lookup === lookup) inFlight.delete(key);
    });
  inFlight.set(key, { lookup, started: Date.now() });
  keepAlive?.(lookup);
  return lookup;
}

function remember(key: string, value: boolean): void {
  roleSeen.delete(key);
  roleSeen.set(key, { value, fresh: Date.now() + ROLE_TTL_MS });
  // A Map keeps insertion order, and `remember` re-inserts, so the first keys are the oldest.
  for (const old of roleSeen.keys()) {
    if (roleSeen.size <= MAX_REMEMBERED) break;
    roleSeen.delete(old);
  }
}

/** Kith's own half of `canAct`: the owner and the organisers it stores, fresh. A failure is "no". */
export async function storedRunner(env: Env, userId: string, circleId: string): Promise<boolean> {
  try {
    return await canAct(env, userId, { circleId, memberRoles: [] });
  } catch (error) {
    console.warn("organiser check failed on the site", circleId, error);
    return false;
  }
}

/**
 * Whether somebody may run a circle, for what a page *shows*, so the site and
 * `/v1` give the same answer: `canAct` with no roles first, which answers from
 * Kith's own rows, and only when that says no, its Discord half, remembered
 * for a minute and served up to five minutes past that while it is refreshed;
 * a failed refresh forgets it. Discord failing, or taking more than three seconds, is "no"
 * for this request, not a slow or broken page.
 */
export async function organiserSeenIn(
  env: Env,
  userId: string,
  circleId: string,
  keepAlive?: (work: Promise<unknown>) => void,
): Promise<boolean> {
  if (await storedRunner(env, userId, circleId)) return true;
  const seen = roleSeen.get(`${circleId}:${userId}`);
  if (seen && seen.fresh > Date.now()) return seen.value;
  const lookup = lookUpRole(env, userId, circleId, keepAlive);
  // An answer gone stale is still the best one for a few minutes: served while the lookup refreshes it.
  if (seen && seen.fresh + ROLE_STALE_MS > Date.now()) return seen.value;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const gaveUp = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), ROLE_WAIT_MS);
  });
  try {
    return await Promise.race([lookup, gaveUp]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The role answer without waiting for Discord, for finding the circles
 * somebody runs by role alone (`GET /me`): the last answer, even one up to
 * five minutes stale (refreshed behind it), or else "no" until a lookup lands.
 * `keepAlive` holds the Worker open for a lookup once the answer has gone.
 */
export function roleSeenNow(env: Env, userId: string, circleId: string, keepAlive?: (work: Promise<unknown>) => void): boolean {
  const seen = roleSeen.get(`${circleId}:${userId}`);
  if (!seen || seen.fresh <= Date.now()) void lookUpRole(env, userId, circleId, keepAlive);
  return seen && seen.fresh + ROLE_STALE_MS > Date.now() ? seen.value : false;
}

/** For tests: forget every remembered role answer. */
export function forgetOrganisers(): void {
  roleSeen.clear();
  inFlight.clear();
}

/** For tests: wait for every role lookup still running. */
export async function settleRoleLookups(): Promise<void> {
  await Promise.all([...inFlight.values()].map((f) => f.lookup));
}
