import type { Env } from '../env.ts'
import { eq } from 'drizzle-orm'
import {
  type SignInTables,
  accountIdOf,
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
    const found = await readSession(sqlOf(env), raw, now.getTime(), false, SIGN_IN_TABLES)
    const userId = found?.account.discordId
    return userId ? { userId } : undefined
  }
  const userId = await legacyUser(env, raw, now)
  return userId ? { userId } : undefined
}

/**
 * The person an old signed cookie names, if it still stands: unexpired, ours,
 * and no older than the person's row. Deleting your data drops the row, and a
 * later visit makes a new one, so a cookie from before the deletion stays dead.
 */
async function legacyUser(env: Env, raw: string, now: Date): Promise<string | undefined> {
  const claim = await readSessionClaim(env, raw, now)
  if (!claim) return undefined
  const known = await db(env)
    .select({ createdAt: schema.users.createdAt })
    .from(schema.users)
    .where(eq(schema.users.discordId, claim.userId))
    .get()
  return known && known.createdAt <= claim.issuedAt ? claim.userId : undefined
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
        avatarUrl: who?.avatar
          ? `https://cdn.discordapp.com/avatars/${userId}/${who.avatar}.png`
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

/** Signing out: the kit session the cookie names is closed. An old cookie has none. */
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
  const userId = await legacyUser(env, raw, now)
  return userId ? kitSessionCookie(await openKithSession(env, userId, now)) : undefined
}
