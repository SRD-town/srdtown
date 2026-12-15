import type { Env } from '../env.ts'
import { eq, lte, ne, sql } from 'drizzle-orm'
import {
  type SignInTables,
  accountIdOf,
  discordAvatar,
  forgetAccount,
  sha256Hex,
  closeSession,
  openSession,
  SESSION_MS,
  saveAccount
} from '@kithtown/worker/auth'
import { d1Sql } from '@kithtown/worker/d1'
import { db, schema } from '../db/index.ts'
import { SESSION_COOKIE, readCookie, readSessionClaim, sign } from './cookies.ts'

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
    // Never renews: only the middleware, which sets the cookie again, may. And
    // only while Kith still holds the person: their row, as well as the session.
    const found = await standing(env, raw, now)
    return found ? { userId: found.discordId } : undefined
  }
  const userId = await legacyUser(env, raw, now)
  return userId ? { userId } : undefined
}

/**
 * The person an old signed cookie names, if it still stands as it did before
 * the kit: unexpired, ours, and no older than the person's row (deleting your
 * data drops the row, and a later visit makes a new one, so a cookie from
 * before the deletion stays dead). One begun on Discord's authorize page
 * still needs its token pair's row, which deleting your data drops. A swapped
 * one reads only in its grace minute, and never once signed out with (itself,
 * or the session it was swapped for).
 */
async function legacyUser(env: Env, raw: string, now: Date): Promise<string | undefined> {
  const claim = await readSessionClaim(env, raw, now)
  if (!claim) return undefined
  // Signed out with it: a copy, or a request still on its way, is no way back in.
  const retired = await db(env)
    .select({
      retiredAt: schema.retiredSessionCookies.retiredAt,
      signedOut: schema.retiredSessionCookies.signedOut
    })
    .from(schema.retiredSessionCookies)
    .where(eq(schema.retiredSessionCookies.hash, await sha256Hex(raw)))
    .get()
  if (retired && (retired.signedOut || Math.floor(now.getTime() / 1000) >= retired.retiredAt))
    return undefined
  const known = await db(env)
    .select({ createdAt: schema.users.createdAt })
    .from(schema.users)
    .where(eq(schema.users.discordId, claim.userId))
    .get()
  if (!known) return undefined
  // A link session stood on the row's age; one from the authorize page on its pair.
  if (claim.via === 'discord') return known.createdAt <= claim.issuedAt ? claim.userId : undefined
  const pair = await db(env)
    .select({ userId: schema.discordTokens.userId })
    .from(schema.discordTokens)
    .where(eq(schema.discordTokens.userId, claim.userId))
    .get()
  // The pair is no longer refreshed, so revoking Kith in Discord no longer
  // ends it: Kith keeps no Discord token (Jrvs's call), and signing out or
  // Delete my data are the ways out.
  // As before the kit, an old cookie stands until its own expiry (at most 60
  // days): it is per browser, and the person's other browsers swap theirs on
  // their own next visit. `discord_tokens` is dropped only once every one has
  // run out.
  return pair ? claim.userId : undefined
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
export async function endSession(
  env: Env,
  cookieHeader: string | undefined,
  now: Date = new Date()
): Promise<void> {
  const raw = readCookie(cookieHeader, SESSION_COOKIE)
  if (!raw) return
  const nowSec = Math.floor(now.getTime() / 1000)
  if (KIT_TOKEN.test(raw)) {
    // A session an old cookie was swapped for: that cookie is retired now too,
    // so neither it nor a swap still on its way brings the session back.
    // Marked before the close, so a swap on its way can't reopen it between
    // the two; a failure marking it never keeps the session open.
    try {
      await db(env)
        .update(schema.retiredSessionCookies)
        .set({ retiredAt: sql`min(retired_at, ${nowSec})`, signedOut: true })
        .where(eq(schema.retiredSessionCookies.sessionId, await sha256Hex(raw)))
    } finally {
      await closeSession(sqlOf(env), raw, SIGN_IN_TABLES)
    }
    return
  }
  // An old signed cookie is retired now, until it would have run out anyway,
  // so it is never swapped again; and the session it was swapped for, if it
  // was, ends with it.
  const id = await swappedId(env, raw)
  await retire(env, raw, now, nowSec, id, true)
  await sqlOf(env).run(`delete from ${SIGN_IN_TABLES.sessions} where id = ?`, id)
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
    // Renewed in its second half, as the kit renews, and only while it stands.
    const found = await standing(env, raw, now)
    if (!found || found.expiresAt - now.getTime() >= SESSION_MS / 2) return undefined
    await sqlOf(env).run(
      `update ${SIGN_IN_TABLES.sessions} set expires_at = ? where id = ?`,
      now.getTime() + SESSION_MS,
      found.id
    )
    return kitSessionCookie(raw)
  }
  const inFlight = swapping.get(raw)
  if (inFlight) return inFlight
  const cookie = swap(env, raw, now).finally(() => swapping.delete(raw))
  swapping.set(raw, cookie)
  return cookie
}

/** The dashboard's requests at once share one swap, per isolate: the same answer, less work. */
const swapping = new Map<string, Promise<string | undefined>>()

/**
 * An old cookie's kit token is derived from it (Kith's secret over the
 * cookie), so every swap of one cookie hands out the same session: the
 * dashboard's requests at once, on any isolate, open one session between them,
 * and a browser that never kept the answer (an aborted fetch, a dropped
 * connection) gets the same cookie again in the grace minute. Only a holder of
 * the old cookie, while it still reads, can learn it: the same holder who
 * could read with it for that minute anyway.
 */
async function swappedToken(env: Env, raw: string): Promise<string> {
  return sign(env, 'swap', raw)
}

async function swappedId(env: Env, raw: string): Promise<string> {
  return sha256Hex(await swappedToken(env, raw))
}

async function swap(env: Env, raw: string, now: Date): Promise<string | undefined> {
  const userId = await legacyUser(env, raw, now)
  if (!userId) return undefined
  const token = await swappedToken(env, raw)
  const id = await sha256Hex(token)
  const at = now.getTime()
  const accountId = await kithAccount(env, userId, now)
  const { sessions } = SIGN_IN_TABLES
  await sqlOf(env).run(
    `delete from ${sessions} where account_id = ? and expires_at <= ?`,
    accountId,
    at
  )
  // Retired before the session opens, so a sign-out with the kit cookie always
  // finds the row to mark; after a minute's grace for the requests already on
  // their way with it (a second swap keeps the first's time). Per cookie, so
  // the person's other browsers swap theirs on their own.
  await retire(env, raw, now, Math.floor(at / 1000) + SWAP_GRACE_SECONDS, id)
  const hash = await sha256Hex(raw)
  try {
    const cookie = await openSwapped(env, userId, token, id, hash, accountId, at)
    if (cookie) {
      // Again once it stands: a failed swap beside this one (another isolate)
      // may have taken the row away before this session went in.
      await retire(env, raw, now, Math.floor(at / 1000) + SWAP_GRACE_SECONDS, id)
      return cookie
    }
  } catch (error) {
    await unretire(env, hash, id).catch(() => undefined)
    throw error
  }
  await unretire(env, hash, id)
  return undefined
}

/**
 * A swap that opened nothing leaves the old cookie as it was, to try again on
 * the next visit, unless a sign-out marked it or another swap's session stands.
 */
async function unretire(env: Env, hash: string, id: string): Promise<void> {
  await sqlOf(env).run(
    `delete from retired_session_cookies where hash = ? and signed_out = 0
     and not exists (select 1 from ${SIGN_IN_TABLES.sessions} where id = ?)`,
    hash,
    id
  )
}

async function openSwapped(
  env: Env,
  userId: string,
  token: string,
  id: string,
  hash: string,
  accountId: string,
  at: number
): Promise<string | undefined> {
  const { sessions } = SIGN_IN_TABLES
  // The same session for every swap of this cookie (a repeat in the grace
  // minute included), and never once a sign-out has marked the cookie: it
  // deleted this very session. Checked in the insert itself, so no sign-out
  // slips in between.
  await sqlOf(env).run(
    `insert into ${sessions} (id, account_id, expires_at)
     select ?, ?, ? where not exists (
       select 1 from retired_session_cookies where hash = ? and signed_out = 1
     ) on conflict (id) do nothing`,
    id,
    accountId,
    at + SESSION_MS,
    hash
  )
  // stillHeld first, always: it forgets an account made for someone whose data
  // was deleted meanwhile, whether or not the session went in.
  if (!(await stillHeld(env, userId, token))) return undefined
  const stands = await sqlOf(env).first<{ id: string }>(
    `select id from ${sessions} where id = ? and expires_at > ?`,
    id,
    at
  )
  return stands ? kitSessionCookie(token) : undefined
}

/** How long an old cookie still reads after its swap, for the requests already on their way. */
const SWAP_GRACE_SECONDS = 60

/** An old signed cookie retired from `from` (unix seconds) until it would have run out. */
async function retire(
  env: Env,
  raw: string,
  now: Date,
  from: number,
  sessionId: string,
  signedOut = false
): Promise<void> {
  const claim = await readSessionClaim(env, raw, now)
  if (!claim) return
  await db(env)
    .insert(schema.retiredSessionCookies)
    .values({
      hash: await sha256Hex(raw),
      retiredAt: from,
      expiresAt: claim.expiresAt,
      sessionId,
      signedOut
    })
    .onConflictDoUpdate({
      target: schema.retiredSessionCookies.hash,
      set: {
        retiredAt: sql`min(retired_at, excluded.retired_at)`,
        signedOut: sql`max(signed_out, excluded.signed_out)`
      }
    })
}

/** Retired old cookies that have run out anyway: the clock's hourly sweep. */
export async function pruneRetiredCookies(env: Env, now: Date): Promise<void> {
  await db(env)
    .delete(schema.retiredSessionCookies)
    .where(lte(schema.retiredSessionCookies.expiresAt, Math.floor(now.getTime() / 1000)))
}

/**
 * Every stored Discord token blanked: migration 0042 blanked those there were,
 * and the hourly clock blanks any the Worker before the kit's sign-in wrote
 * while that release went out. The rows stay for old cookies' swaps.
 */
export async function blankDiscordTokens(env: Env): Promise<void> {
  await db(env)
    .update(schema.discordTokens)
    // Past any refresh, as 0042 set them: the Worker before this one, while it
    // still serves, never asks Discord with a blank token and drops the row.
    .set({ accessToken: '', refreshToken: '', expiresAt: 4102444800 })
    .where(ne(schema.discordTokens.refreshToken, ''))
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
