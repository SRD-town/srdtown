/**
 * The tables sign-in keeps, as SQL a site copies into its own migrations (or
 * runs with `wrangler d1 execute`). Each statement is `if not exists`, so it
 * is safe on a database that already has them, as both sites' do.
 */
export const SIGN_IN_SQL = `-- Accounts and sessions, as @kithtown/worker's sign-in keeps them.
--
-- An account's id is made on its first sign-in and found again by its
-- discord_id. name and avatar_url are Discord's, refreshed by every sign-in.
create table if not exists accounts (
  account_id text primary key,
  discord_id text unique,
  name text,
  avatar_url text,
  email text,
  created_at integer not null,
  updated_at integer not null
);

-- A session is a random token in an HttpOnly cookie; this keeps only its
-- SHA-256, so a read of the database signs nobody in.
create table if not exists sessions (
  id text primary key,
  account_id text not null references accounts(account_id) on delete cascade,
  expires_at integer not null
);
create index if not exists sessions_by_account on sessions(account_id);
`

/**
 * The test seam's columns (`AuthConfig.testSignIn`), added to `SIGN_IN_SQL`'s
 * accounts: a test account signs in by email and password, with no Discord id.
 * Not `if not exists` (SQLite has none for a column): run it once, in its own
 * migration, on a site that turns the seam on.
 */
export const TEST_SIGN_IN_SQL = `-- A test account (no Discord): its email and its password's PBKDF2 hash.
alter table accounts add column test_email text;
alter table accounts add column secret text;
create unique index if not exists accounts_by_test_email on accounts(test_email);
`

/**
 * Email-and-password sign-in's columns and tables (`AuthConfig.password`),
 * for a database whose accounts table is `accounts`; {@link passwordSignInSql}
 * names another. Not `if not exists` for the columns (SQLite has none): run it
 * once, in its own migration.
 *
 *   - `password_email`: the address the account signs in with, lowercased.
 *   - `password_hash`: `pbkdf2-sha256$<iterations>$<salt>$<hash>`, salted per account.
 *   - `email_verified_at`: when a link sent to that address was opened.
 *   - `sign_in_tokens`: reset and verify links, kept only as their SHA-256.
 *   - `sign_in_attempts`: counts per window, for the rate limits.
 */
export function passwordSignInSql(accounts = 'accounts'): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(accounts))
    throw new Error(`Not a table name: ${JSON.stringify(accounts)}`)
  return `-- Email-and-password sign-in.
alter table ${accounts} add column password_email text;
alter table ${accounts} add column password_hash text;
alter table ${accounts} add column email_verified_at integer;
create unique index if not exists ${accounts}_by_password_email on ${accounts}(password_email);

create table if not exists sign_in_tokens (
  id text primary key,
  account_id text not null references ${accounts}(account_id) on delete cascade,
  kind text not null,
  expires_at integer not null
);
create index if not exists sign_in_tokens_by_account on sign_in_tokens(account_id);

create table if not exists sign_in_attempts (
  key text primary key,
  window_start integer not null,
  count integer not null
);
create index if not exists sign_in_attempts_by_window on sign_in_attempts(window_start);
`
}

/** {@link passwordSignInSql} for the `accounts` table `SIGN_IN_SQL` makes. */
export const PASSWORD_SIGN_IN_SQL: string = passwordSignInSql()

/**
 * The hand-off's passes (`AuthConfig.handOff`): a site that hands its
 * signed-in visitors on to its siblings keeps each pass here for a minute,
 * until the sibling redeems it. Only the code's SHA-256 is kept.
 */
export const HAND_OFF_SQL = `-- Passes this site gave a sibling site, each spent once within a minute.
create table if not exists sign_in_passes (
  id text primary key,
  account_id text not null,
  audience text not null,
  challenge text not null,
  expires_at integer not null
);
create index if not exists sign_in_passes_by_expiry on sign_in_passes(expires_at);
`

/**
 * The tie a site that takes hand-offs keeps (`AuthConfig.handOff`): each of its
 * accounts tied to the sibling account that first handed it on, as
 * `<sibling>:<its account id>`. Not `if not exists` (SQLite has none for a
 * column): run it once, in its own migration. A site whose accounts table has
 * another name passes it.
 */
export const handOffTieSql = (accounts = 'accounts'): string => {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(accounts))
    throw new Error(`Not a table name: ${JSON.stringify(accounts)}`)
  return `-- Each account's tie to the sibling site's account it was handed on from.
alter table ${accounts} add column central_id text;
create unique index if not exists ${accounts}_by_central_id on ${accounts}(central_id);
`
}

/** {@link handOffTieSql} for the `accounts` table `SIGN_IN_SQL` makes. */
export const HAND_OFF_TIE_SQL: string = handOffTieSql()

/**
 * Google sign-in's column (`AuthConfig.google`), for a database whose accounts
 * table is `accounts`; {@link googleSignInSql} names another. Run it once, in
 * its own migration.
 */
export function googleSignInSql(accounts = 'accounts'): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(accounts))
    throw new Error(`Not a table name: ${JSON.stringify(accounts)}`)
  return `-- Google sign-in: the Google account's \`sub\`, one account each.
alter table ${accounts} add column google_id text;
create unique index if not exists ${accounts}_by_google_id on ${accounts}(google_id);
`
}

/** {@link googleSignInSql} for the `accounts` table `SIGN_IN_SQL` makes. */
export const GOOGLE_SIGN_IN_SQL: string = googleSignInSql()

/**
 * The column a Discord account attached to an account born without one (by
 * email or Google) signs in through, so the account stays `account:<id>` to
 * the rooms. Needed with `AuthConfig.password` or `AuthConfig.google`; run it
 * once, in its own migration. {@link linkedDiscordSql} names another table.
 */
export function linkedDiscordSql(accounts = 'accounts'): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(accounts))
    throw new Error(`Not a table name: ${JSON.stringify(accounts)}`)
  return `-- Discord attached to an account born by email or Google.
alter table ${accounts} add column linked_discord_id text;
create unique index if not exists ${accounts}_by_linked_discord_id on ${accounts}(linked_discord_id);

-- One-time tokens (also made by PASSWORD_SIGN_IN_SQL): here, proof of a recent sign-in.
create table if not exists sign_in_tokens (
  id text primary key,
  account_id text not null references ${accounts}(account_id) on delete cascade,
  kind text not null,
  expires_at integer not null
);
create index if not exists sign_in_tokens_by_account on sign_in_tokens(account_id);
`
}

/** {@link linkedDiscordSql} for the `accounts` table `SIGN_IN_SQL` makes. */
export const LINKED_DISCORD_SQL: string = linkedDiscordSql()
