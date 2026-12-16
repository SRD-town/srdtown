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
