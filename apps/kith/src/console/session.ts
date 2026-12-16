import type { Env } from '../env.ts'
import { eq } from 'drizzle-orm'
import {
  type SignInTables,
  accountIdOf,
  discordAvatar,
  forgetAccount,
  sha256Hex,
  openSession,
  SESSION_MS,
  saveAccount
} from '@kithtown/worker/auth'
import { d1Sql } from '@kithtown/worker/d1'
import { db, schema } from '../db/index.ts'
import { SESSION_COOKIE, readCookie } from './cookies.ts'

/**
 * Who is asking: the kit's sign-in (`@kithtown/worker/auth`), as every site
 * keeps it. The cookie holds a random token and D1 only its SHA-256, in the kit's
 * tables under Kith's names: Kith's own `sessions` are game sessions.

 */
export const SIGN_IN_TABLES: SignInTables = {
  accounts: 'sign_in_accounts',
  sessions: 'sign_in_sessions'
}

export interface ConsoleSession {
  /** The Discord id: Kith keys everything a person has by it. */
  userId: string
}

/**
 * A kit session that stands, and whose person Kith still holds (their row as
 * well as the session), with its id and expiry; one query.
 */
async function standing(
  env: Env,
  token: string,
  now: Date
): Promise<{ id: string; discordId: string; expiresAt: number } | undefined> {
  const { accounts, sessions } = SIGN_IN_TABLES
  const id = await sha256Hex(token)
  const row = await sqlOf(env).first<{ discord_id: string; expires_at: number }>(
    `select ${accounts}.discord_id, ${sessions}.expires_at from ${sessions}
     join ${accounts} on ${accounts}.account_id = ${sessions}.account_id
     join users on users.discord_id = ${accounts}.discord_id
     where ${sessions}.id = ? and ${sessions}.expires_at > ?`,
    id,
    now.getTime()
  )
  return row ? { id, discordId: row.discord_id, expiresAt: row.expires_at } : undefined
}

/**
 * Whether the cookie's session stands for an account born by email or Google:
 * no Discord of its own, so no users row and none of Kith's pages, but the
 * central account a game site's player signs in with (Sign in with Kith).
 */
export async function centralOnlySession(
  env: Env,
  cookieHeader: string | undefined,
  now: Date
): Promise<boolean> {
  const raw = readCookie(cookieHeader, SESSION_COOKIE)
  if (!raw || !KIT_TOKEN.test(raw)) return false
  return (await centralStanding(env, raw, now)) !== undefined
}

/**
 * Whether the cookie's session stands for an account born by email whose
 * address is not confirmed yet: no game site gets a pass for it until it is.
 */
export async function unconfirmedSession(
  env: Env,
  cookieHeader: string | undefined,
  now: Date
): Promise<boolean> {
  const raw = readCookie(cookieHeader, SESSION_COOKIE)
  if (!raw || !KIT_TOKEN.test(raw)) return false
  const { accounts, sessions } = SIGN_IN_TABLES
  const row = await sqlOf(env).first<{ n: number }>(
    `select 1 as n from ${sessions}
     join ${accounts} on ${accounts}.account_id = ${sessions}.account_id
     where ${sessions}.id = ? and ${sessions}.expires_at > ? and ${accounts}.discord_id is null
       and ${accounts}.password_email is not null and ${accounts}.email_verified_at is null`,
    await sha256Hex(raw),
    now.getTime()
  )
  return row !== null
}

/** {@link standing} for an account born by email or Google (no Discord of its own). */
async function centralStanding(
  env: Env,
  token: string,
  now: Date
): Promise<{ id: string; expiresAt: number } | undefined> {
  const { accounts, sessions } = SIGN_IN_TABLES
  const id = await sha256Hex(token)
  const row = await sqlOf(env).first<{ expires_at: number }>(
    `select ${sessions}.expires_at from ${sessions}
     join ${accounts} on ${accounts}.account_id = ${sessions}.account_id
     where ${sessions}.id = ? and ${sessions}.expires_at > ? and ${accounts}.discord_id is null`,
    id,
    now.getTime()
  )
  return row ? { id, expiresAt: row.expires_at } : undefined
}

/** A kit session's token: 32 random bytes, hex. Anything else is no session. */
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
  if (!raw || !KIT_TOKEN.test(raw)) return undefined
  // Never renews: only the middleware, which sets the cookie again, may. And
  // only while Kith still holds the person: their row, as well as the session.
  const found = await standing(env, raw, now)
  return found ? { userId: found.discordId } : undefined
}

/**
 * A kit session opened for this Discord id: its token, for the cookie. The
 * account is the kit's, found by the Discord id (made on its first sign-in);
 * its name and avatar come from Kith's own row for them, when there is one.
 */
export async function openKithSession(env: Env, userId: string, now: Date): Promise<string> {
  return openSession(sqlOf(env), await kithAccount(env, userId, now), now.getTime(), SIGN_IN_TABLES)
}

/** The person's sign-in account, made or brought up to date from their users row. */
async function kithAccount(env: Env, userId: string, now: Date): Promise<string> {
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
  return accountId
}

/**
 * The session the cookie names is ended: signing out, and signing in again
 * over it (as the kit's own sign-in does).
 */
export async function endSession(env: Env, cookieHeader: string | undefined): Promise<void> {
  const raw = readCookie(cookieHeader, SESSION_COOKIE)
  if (!raw || !KIT_TOKEN.test(raw)) return
  const id = await sha256Hex(raw)
  await env.DB.prepare(`delete from ${SIGN_IN_TABLES.sessions} where id = ?`).bind(id).run()
}

/**
 * The cookie this request's session should leave with, or undefined: a kit
 * session in its second half is renewed for another full term, as the kit
 * renews, so somebody who keeps coming back is never asked to sign in again.
 */
export async function renewSession(
  env: Env,
  cookieHeader: string | undefined,
  now: Date
): Promise<string | undefined> {
  const raw = readCookie(cookieHeader, SESSION_COOKIE)
  if (!raw || !KIT_TOKEN.test(raw)) return undefined
  // Only while it stands: Kith's own person, or an account born by email or
  // Google, which has no users row but signs in to the game sites.
  const found = (await standing(env, raw, now)) ?? (await centralStanding(env, raw, now))
  if (!found || found.expiresAt - now.getTime() >= SESSION_MS / 2) return undefined
  await sqlOf(env).run(
    `update ${SIGN_IN_TABLES.sessions} set expires_at = ? where id = ?`,
    now.getTime() + SESSION_MS,
    found.id
  )
  return kitSessionCookie(raw)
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
