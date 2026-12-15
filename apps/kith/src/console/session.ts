import type { Env } from '../env.ts'
import { eq } from 'drizzle-orm'
import {
  type SignInTables,
  accountIdOf,
  discordAvatar,
  forgetAccount,
  closeSession,
  openSession,
  readSession,
  SESSION_MS,
  saveAccount
} from '@kithtown/worker/auth'
import { d1Sql } from '@kithtown/worker/d1'
import { db, schema } from '../db/index.ts'
import { SESSION_COOKIE, readCookie, readSessionClaim } from './cookies.ts'

/**
 * Who is asking: the kit's sign-in (`@kithtown/worker/auth`), as every site
 * keeps it. The cookie holds a random token and D1 only its SHA-256, in the kit's
 * tables under Kith's names: Kith's own `sessions` are game sessions.
 *
 * A cookie from before the kit (signed `userId.expiresAt[.via].signature`) still
 * reads, and the first request that carries it swaps it for a kit session
 * (`swapOrRenew`), so nobody was signed out by the move.
 */
export const SIGN_IN_TABLES: SignInTables = {
  accounts: 'sign_in_accounts',
  sessions: 'sign_in_sessions'
}

export interface ConsoleSession {
  /** The Discord id: Kith keys everything a person has by it. */
  userId: string
}

/** A kit session's token: 32 random bytes, hex. An old signed cookie always holds a dot. */
const KIT_TOKEN = /^[0-9a-f]{64}$/

const sqlOf = (env: Env) => d1Sql(env.DB)

/** The session's cookie, for as long as a kit session lasts. */
export function kitSessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}`
}

export async function sessionFrom(
  env: Env,
  cookieHeader: string | undefined,
  now: Date
): Promise<ConsoleSession | undefined> {
  const raw = readCookie(cookieHeader, SESSION_COOKIE)
  if (!raw) return undefined
  if (KIT_TOKEN.test(raw)) {
    // Never renews: only the middleware, which sets the cookie again, may.
    const found = await readSession(sqlOf(env), raw, now.getTime(), false, SIGN_IN_TABLES)
    const userId = found?.account.discordId
    return userId ? { userId } : undefined
  }
  const userId = await legacyUser(env, raw, now)
  return userId ? { userId } : undefined
}

/**
 * The person an old signed cookie names, if it still stands as it did before
 * the kit: unexpired, ours, and no older than the person's row (deleting your
 * data drops the row, and a later visit makes a new one, so a cookie from
 * before the deletion stays dead). One begun on Discord's authorize page
 * stood only while Kith still held its token pair, which a revoked grant or a
 * refused refresh deleted, so it still needs that row.
 */
async function legacyUser(env: Env, raw: string, now: Date): Promise<string | undefined> {
  const claim = await readSessionClaim(env, raw, now)
  if (!claim) return undefined
  const known = await db(env)
    .select({ createdAt: schema.users.createdAt })
    .from(schema.users)
    .where(eq(schema.users.discordId, claim.userId))
    .get()
  if (!known) return undefined
  // A link session stood on the row's age; one from the authorize page on its
  // pair (which deleting your data drops), as before.
  if (claim.via === 'discord') return known.createdAt <= claim.issuedAt ? claim.userId : undefined
  const pair = await db(env)
    .select({ expiresAt: schema.discordTokens.expiresAt })
    .from(schema.discordTokens)
    .where(eq(schema.discordTokens.userId, claim.userId))
    .get()
  // A swapped pair runs out a minute after its swap (see `swap`), so a copy of
  // the old cookie stops working once the browser holds a kit session.
  return pair && pair.expiresAt > Math.floor(now.getTime() / 1000) ? claim.userId : undefined
}

/**
 * A kit session opened for this Discord id: its token, for the cookie. The
 * account is the kit's, found by the Discord id (made on its first sign-in);
 * its name and avatar come from Kith's own row for them, when there is one.
 */
export async function openKithSession(env: Env, userId: string, now: Date): Promise<string> {
  const sql = sqlOf(env)
  const at = now.getTime()
  const who = await db(env)
    .select({
      username: schema.users.username,
      globalName: schema.users.globalName,
      avatar: schema.users.avatar
    })
    .from(schema.users)
    .where(eq(schema.users.discordId, userId))
    .get()
  const save = (accountId: string) =>
    saveAccount(
      sql,
      {
        accountId,
        discordId: userId,
        name: who?.globalName ?? who?.username ?? null,
        // Discord's own picture, or the default it draws (which needs a real, numeric id).
        avatarUrl:
          who?.avatar || /^\d+$/.test(userId)
            ? discordAvatar({
                id: userId,
                username: who?.username ?? '',
                avatar: who?.avatar ?? null
              })
            : null,
        email: null
      },
      at,
      true,
      SIGN_IN_TABLES
    )
  const known = await accountIdOf(sql, userId, undefined, SIGN_IN_TABLES)
  let accountId = known ?? crypto.randomUUID()
  try {
    await save(accountId)
  } catch (error) {
    // Two first sign-ins at once (two tabs): the other made the account.
    const made = known === null ? await accountIdOf(sql, userId, undefined, SIGN_IN_TABLES) : null
    if (made === null) throw error
    accountId = made
    await save(accountId)
  }
  return openSession(sql, accountId, at, SIGN_IN_TABLES)
}

/**
 * The kit session the cookie names is closed: signing out, and signing in
 * again over it (as the kit's own sign-in does). An old cookie has none.
 */
export async function endSession(env: Env, cookieHeader: string | undefined): Promise<void> {
  const raw = readCookie(cookieHeader, SESSION_COOKIE)
  if (raw && KIT_TOKEN.test(raw)) await closeSession(sqlOf(env), raw, SIGN_IN_TABLES)
}

/**
 * The cookie this request's session should leave with, or undefined: an old
 * signed cookie that still stands is swapped for a kit session, and a kit
 * session in its second half is renewed for another full term, so somebody who
 * keeps coming back is never asked to sign in again.
 */
export async function swapOrRenew(
  env: Env,
  cookieHeader: string | undefined,
  now: Date
): Promise<string | undefined> {
  const raw = readCookie(cookieHeader, SESSION_COOKIE)
  if (!raw) return undefined
  if (KIT_TOKEN.test(raw)) {
    const found = await readSession(sqlOf(env), raw, now.getTime(), true, SIGN_IN_TABLES)
    return found?.renewed ? kitSessionCookie(raw) : undefined
  }
  const inFlight = swapping.get(raw)
  if (inFlight) return inFlight
  const cookie = swap(env, raw, now).finally(() => swapping.delete(raw))
  swapping.set(raw, cookie)
  return cookie
}

/**
 * One swap per old cookie at a time, per isolate: the dashboard asks for
 * several things at once, and each would otherwise open a session of its own
 * that the browser then drops (it keeps the last cookie set). A request on
 * another isolate can still open one; it is never used and runs out in 30 days.
 */
const swapping = new Map<string, Promise<string | undefined>>()

/** How long an old cookie still reads after its swap, for requests already on their way. */
const SWAP_GRACE_SECONDS = 60

async function swap(env: Env, raw: string, now: Date): Promise<string | undefined> {
  const userId = await legacyUser(env, raw, now)
  if (!userId) return undefined
  const token = await stillHeld(env, userId, await openKithSession(env, userId, now))
  if (!token) return undefined
  // A pair the Worker before this one wrote while the release went out is
  // blanked too (migration 0042 blanked the rest).
  // The pair runs out a minute from now (requests already in flight with
  // the old cookie still read it), so the old cookie is never swapped again,
  // and signing out of the kit session ends it.
  await db(env)
    .update(schema.discordTokens)
    .set({
      accessToken: '',
      refreshToken: '',
      expiresAt: Math.floor(now.getTime() / 1000) + SWAP_GRACE_SECONDS
    })
    .where(eq(schema.discordTokens.userId, userId))
  return kitSessionCookie(token)
}

/**
 * The session's token if Kith still holds the person once it is open, or
 * undefined with the session closed: a Delete my data that ran while it was
 * being opened would otherwise leave them signed in to nothing.
 */
export async function stillHeld(
  env: Env,
  userId: string,
  token: string
): Promise<string | undefined> {
  const known = await db(env)
    .select({ discordId: schema.users.discordId })
    .from(schema.users)
    .where(eq(schema.users.discordId, userId))
    .get()
  if (known) return token
  await forgetSignIn(env, userId)
  return undefined
}

/** The person's sign-in account and every session it has. */
async function forgetSignIn(env: Env, userId: string): Promise<void> {
  const sql = sqlOf(env)
  const accountId = await accountIdOf(sql, userId, undefined, SIGN_IN_TABLES)
  if (accountId) await forgetAccount(sql, accountId, SIGN_IN_TABLES)
}
