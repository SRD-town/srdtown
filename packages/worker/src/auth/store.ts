/** Accounts and sessions, in a site's D1 database (`SIGN_IN_SQL` from `@kithtown/worker/d1`). */

import type { Sql } from '../d1/sql'
import { randomToken, sha256Hex } from './crypto'

/** How an account signs in, and the profile that sign-in brings. */
export interface SignIn {
  /** `null` only for a test account (`TEST_SIGN_IN_SQL`), which signs in by email. */
  discordId: string | null
  /** A test account's email; absent or `null` for a Discord one. */
  testEmail?: string | null | undefined
  name: string | null
  avatarUrl: string | null
  email: string | null
}

export interface Account extends SignIn {
  accountId: string
  /** The address it signs in with by password, where the site has `PASSWORD_SIGN_IN_SQL`'s columns and one is set. */
  passwordEmail?: string | null | undefined
  /** When a link sent to that address was opened, or `null`. */
  emailVerifiedAt?: number | null | undefined
}

interface AccountRow {
  account_id: string
  discord_id: string | null
  /** Only where the site added the test seam's columns (`TEST_SIGN_IN_SQL`). */
  test_email?: string | null
  /** Only where the site added `PASSWORD_SIGN_IN_SQL`'s columns. */
  password_email?: string | null
  email_verified_at?: number | null
  name: string | null
  avatar_url: string | null
  email: string | null
}

function accountOf(row: AccountRow): Account {
  return {
    accountId: row.account_id,
    discordId: row.discord_id,
    ...(row.test_email ? { testEmail: row.test_email } : {}),
    ...(row.password_email ? { passwordEmail: row.password_email } : {}),
    ...(row.password_email ? { emailVerifiedAt: row.email_verified_at ?? null } : {}),
    name: row.name,
    avatarUrl: row.avatar_url,
    email: row.email
  }
}

/**
 * The two tables sign-in keeps. A site whose database already has a table of
 * either name (Kith's `sessions` are game sessions) names its own, and passes
 * them to every call here and to `AuthConfig.tables`.
 */
export interface SignInTables {
  accounts: string
  sessions: string
  /** The hand-off's passes (`HAND_OFF_SQL`). Default `sign_in_passes`. */
  passes?: string | undefined
}

/** The tables `SIGN_IN_SQL` makes. */
export const SIGN_IN_TABLES: SignInTables = { accounts: 'accounts', sessions: 'sessions' }

/** The table `HAND_OFF_SQL` makes, where a site names none. */
export const PASSES_TABLE = 'sign_in_passes'

const TABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/

/** The names, checked: they are written into the SQL, so only a plain identifier passes. */
export function signInTables(tables: SignInTables = SIGN_IN_TABLES): Required<SignInTables> {
  const named = { ...tables, passes: tables.passes ?? PASSES_TABLE }
  for (const name of [named.accounts, named.sessions, named.passes])
    if (!TABLE_NAME.test(name)) throw new Error(`Not a table name: ${JSON.stringify(name)}`)
  return named
}

/** How long a session lasts; one used in its second half is renewed for as long again. */
export const SESSION_MS: number = 30 * 24 * 60 * 60 * 1000

/**
 * The `discord_id` of an account made ahead for someone who has not signed in
 * yet, under their Discord username, so what is saved for them waits until
 * their first sign-in takes it over.
 */
export const waitingFor = (username: string): string => `pending:${username.trim().toLowerCase()}`

/**
 * The id of the account this Discord id signs in to, or `null` for its first.
 * Given `username`, a first sign-in takes over the account made ahead under
 * it ({@link waitingFor}). Discord usernames are unique but can change hands,
 * so a site turns this on only where that risk is accepted (`claimWaiting`).
 */
export async function accountIdOf(
  sql: Sql,
  discordId: string,
  username?: string,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<string | null> {
  const { accounts } = signInTables(tables)
  const row = await sql.first<{ account_id: string }>(
    `select account_id from ${accounts} where discord_id = ?`,
    discordId
  )
  if (row || !username) return row?.account_id ?? null
  const ahead = await sql.first<{ account_id: string }>(
    `select account_id from ${accounts} where discord_id = ?`,
    waitingFor(username)
  )
  return ahead?.account_id ?? null
}

/**
 * Saves the account under its id, its profile refreshed from the sign-in.
 * `keepEmail`: this sign-in never asked for the email, so a saved one stays.
 */
export async function saveAccount(
  sql: Sql,
  account: Account,
  now: number,
  keepEmail = false,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<void> {
  const { accounts } = signInTables(tables)
  const email = keepEmail ? `coalesce(excluded.email, ${accounts}.email)` : 'excluded.email'
  await sql.run(
    `insert into ${accounts} (account_id, discord_id, name, avatar_url, email, created_at, updated_at)
     values (?, ?, ?, ?, ?, ?, ?)
     on conflict (account_id) do update set
       discord_id = excluded.discord_id, name = excluded.name,
       avatar_url = excluded.avatar_url, email = ${email},
       updated_at = excluded.updated_at`,
    account.accountId,
    account.discordId,
    account.name,
    account.avatarUrl,
    account.email,
    now,
    now
  )
}

/** A test account's stored password hash, or `undefined` when there is no such account. */
export async function testSecret(
  sql: Sql,
  email: string,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<string | null | undefined> {
  const row = await sql.first<{ secret: string | null }>(
    `select secret from ${signInTables(tables).accounts} where test_email = ?`,
    email
  )
  return row === null ? undefined : row.secret
}

/** The id of the test account `email` signs in to, or `null` for its first. */
export async function testAccountIdOf(
  sql: Sql,
  email: string,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<string | null> {
  const row = await sql.first<{ account_id: string }>(
    `select account_id from ${signInTables(tables).accounts} where test_email = ?`,
    email
  )
  return row?.account_id ?? null
}

/** Saves a test account: no Discord id, its email and the password's hash (kept once set). */
export async function saveTestAccount(
  sql: Sql,
  account: { accountId: string; email: string; secret: string },
  now: number,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<void> {
  const { accounts } = signInTables(tables)
  await sql.run(
    `insert into ${accounts}
       (account_id, discord_id, test_email, name, avatar_url, email, secret, created_at, updated_at)
     values (?, null, ?, null, null, ?, ?, ?, ?)
     on conflict (account_id) do update set
       secret = coalesce(${accounts}.secret, excluded.secret), updated_at = excluded.updated_at`,
    account.accountId,
    account.email,
    account.email,
    account.secret,
    now,
    now
  )
}

/** A new session for the account: the cookie's token. Its expired sessions go. */
export async function openSession(
  sql: Sql,
  accountId: string,
  now: number,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<string> {
  const { sessions } = signInTables(tables)
  const token = randomToken()
  await sql.run(`delete from ${sessions} where account_id = ? and expires_at <= ?`, accountId, now)
  await sql.run(
    `insert into ${sessions} (id, account_id, expires_at) values (?, ?, ?)`,
    await sha256Hex(token),
    accountId,
    now + SESSION_MS
  )
  return token
}

export interface Session {
  account: Account
  /** Whether this read renewed it, so the cookie is set again. */
  renewed: boolean
}

/**
 * The live session the token names, `null` if none. With `renew`, one in its
 * second half is renewed: only a caller that sets the cookie again may renew,
 * or the database outlives the cookie.
 */
export async function readSession(
  sql: Sql,
  token: string,
  now: number,
  renew = true,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<Session | null> {
  const { accounts, sessions } = signInTables(tables)
  const id = await sha256Hex(token)
  const row = await sql.first<AccountRow & { expires_at: number }>(
    `select ${accounts}.*, ${sessions}.expires_at from ${sessions}
     join ${accounts} on ${accounts}.account_id = ${sessions}.account_id
     where ${sessions}.id = ? and ${sessions}.expires_at > ?`,
    id,
    now
  )
  if (row === null) return null
  const renewed = renew && row.expires_at - now < SESSION_MS / 2
  if (renewed)
    await sql.run(`update ${sessions} set expires_at = ? where id = ?`, now + SESSION_MS, id)
  return { account: accountOf(row), renewed }
}

export async function closeSession(
  sql: Sql,
  token: string,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<void> {
  const { sessions } = signInTables(tables)
  await sql.run(`delete from ${sessions} where id = ?`, await sha256Hex(token))
}

/**
 * The account's sign-in and every session it has, gone. What the site saved
 * for the account is the site's to delete first (`AuthConfig.removeAccount`).
 */
export async function forgetAccount(
  sql: Sql,
  accountId: string,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<void> {
  const { accounts, sessions } = signInTables(tables)
  // Sessions first, so a `sessions` table declared without `on delete cascade` never blocks it.
  await sql.run(`delete from ${sessions} where account_id = ?`, accountId)
  await sql.run(`delete from ${accounts} where account_id = ?`, accountId)
}

/** The account with this id, or `null`. */
export async function accountById(
  sql: Sql,
  accountId: string,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<Account | null> {
  const row = await sql.first<AccountRow>(
    `select * from ${signInTables(tables).accounts} where account_id = ?`,
    accountId
  )
  return row === null ? null : accountOf(row)
}

/** How long a hand-off's pass stands: one browser redirect and one Worker's fetch. */
export const PASS_MS: number = 60 * 1000

/** A pass one site gives another: whose it is, for which site, and the PKCE challenge it is bound to. */
export interface Pass {
  accountId: string
  /** The sibling site's name it was given for. */
  audience: string
  /** The SHA-256 (hex) of the verifier the sibling must show to redeem it. */
  challenge: string
}

/**
 * A pass for the account: its code, for the redirect. Only the code's SHA-256
 * is kept, so a read of the database redeems nothing. Expired passes go.
 */
export async function issuePass(
  sql: Sql,
  pass: Pass,
  now: number,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<string> {
  const { passes } = signInTables(tables)
  const code = randomToken()
  await sql.run(`delete from ${passes} where expires_at <= ?`, now)
  await sql.run(
    `insert into ${passes} (id, account_id, audience, challenge, expires_at) values (?, ?, ?, ?, ?)`,
    await sha256Hex(code),
    pass.accountId,
    pass.audience,
    pass.challenge,
    now + PASS_MS
  )
  return code
}

/**
 * The pass the code names, spent: deleted in the same statement that reads it,
 * so two redemptions of one code can never both succeed. `null` for no such
 * pass or an expired one.
 */
export async function redeemPass(
  sql: Sql,
  code: string,
  now: number,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<Pass | null> {
  const { passes } = signInTables(tables)
  const row = await sql.first<{
    account_id: string
    audience: string
    challenge: string
    expires_at: number
  }>(
    `delete from ${passes} where id = ? returning account_id, audience, challenge, expires_at`,
    await sha256Hex(code)
  )
  if (row === null || row.expires_at <= now) return null
  return { accountId: row.account_id, audience: row.audience, challenge: row.challenge }
}

/**
 * The account tied to a sibling site's account (`HAND_OFF_TIE_SQL`'s
 * `central_id`, `<sibling>:<its account id>`), or `null`.
 */
export async function accountIdOfCentral(
  sql: Sql,
  centralId: string,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<string | null> {
  const row = await sql.first<{ account_id: string }>(
    `select account_id from ${signInTables(tables).accounts} where central_id = ?`,
    centralId
  )
  return row?.account_id ?? null
}

/** Ties the account to a sibling's account, in place of any earlier tie of either. */
export async function tieAccount(
  sql: Sql,
  accountId: string,
  centralId: string,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<void> {
  const { accounts } = signInTables(tables)
  await sql.run(
    `update ${accounts} set central_id = null where central_id = ? and account_id <> ?`,
    centralId,
    accountId
  )
  await sql.run(`update ${accounts} set central_id = ? where account_id = ?`, centralId, accountId)
}

/** The name and avatar a hand-off brought, where it brought them: a blank never wipes a saved one. */
export async function refreshProfile(
  sql: Sql,
  accountId: string,
  profile: { name: string | null; avatarUrl: string | null },
  now: number,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<void> {
  await sql.run(
    `update ${signInTables(tables).accounts} set name = coalesce(?, name),
       avatar_url = coalesce(?, avatar_url), updated_at = ? where account_id = ?`,
    profile.name,
    profile.avatarUrl,
    now,
    accountId
  )
}

/** A new account, made by a first hand-off and tied to the sibling's account. */
export async function saveTiedAccount(
  sql: Sql,
  account: {
    accountId: string
    centralId: string
    discordId: string | null
    name: string | null
    avatarUrl: string | null
  },
  now: number,
  tables: SignInTables = SIGN_IN_TABLES
): Promise<void> {
  const { accounts } = signInTables(tables)
  await sql.run(
    `insert into ${accounts}
       (account_id, discord_id, central_id, name, avatar_url, email, created_at, updated_at)
     values (?, ?, ?, ?, ?, null, ?, ?)`,
    account.accountId,
    account.discordId,
    account.centralId,
    account.name,
    account.avatarUrl,
    now,
    now
  )
}
