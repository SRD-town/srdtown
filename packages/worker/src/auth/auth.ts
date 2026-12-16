/**
 * Discord sign-in for a site's Worker: OAuth with PKCE (arctic), accounts and
 * sessions in D1 (`./store.ts`), the session in an HttpOnly cookie. Both SRD
 * sites ran their own copy of this; `createAuth` is that copy, configured.
 *
 *   - `GET  sign-in?to=`  → Discord; `to` is a path on this site, so the
 *     player comes back to the page they left.
 *   - `GET  callback`     → the account saved, a session opened, back to `to`.
 *     A round trip that did not finish lands there signed out, with the
 *     `failedMark` cookie (when configured) so the page can say so.
 *   - `GET  session`      → who is signed in ({@link SessionAnswer}), or 401.
 *   - `POST sign-out`     → the session closed.
 *   - `POST delete-account` → `removeAccount`, then the sign-in and every session.
 *   - `GET  export-account` → everything the account holds, as one JSON file
 *     ({@link AccountExport}): its sign-in, less any credential, and what
 *     `exportAccount` answers for the site. Served only where the site sets
 *     `exportAccount`, so no file claims to be whole that is not.
 *
 * Opt-ins a site turns on in {@link AuthConfig}:
 *
 *   - `activity`: a Discord Activity's frame signs in through `GET activity`
 *     (the client id) and `POST activity {code}` (the Embedded App SDK's code
 *     traded for a session and Discord's access token). Discord shows the frame
 *     on discord.com, so its cookies are partitioned (CHIPS), and its POSTs
 *     count as the site's own.
 *   - `callbackOrigin` with `previewSuffix`: a preview build's round trip comes
 *     back through the one callback Discord lists, which hands the code on to
 *     the preview named in the state. The state is the browser's to write, so
 *     only a host the site alone can serve is ever handed a code: one DNS label
 *     followed by the site's own preview suffix.
 *   - `testSignIn`: `POST test-sign-in {email, password, flow}`, accounts with
 *     no Discord, for end-to-end tests. Never on in production.
 *   - `handOff`: signed in on one family site, signed in on its siblings, by a
 *     link through `hand-off` (below). Each site keeps its own accounts and
 *     sessions; each account is tied to the one it was first handed on from.
 *
 * The hand-off is OAuth's code flow with PKCE between two sites, each its own
 * Worker, with no secret shared. A link from site A to site B goes to B's
 * `GET hand-off?from=a&to=/path`:
 *
 *   1. B, signed out, keeps a state and a PKCE verifier in a short cookie and
 *      sends the browser to A's `GET hand-off?for=b&state&challenge`.
 *   2. A, signed in with Discord, keeps a one-minute pass bound to `b` and the
 *      challenge, and sends the browser back to B's `hand-off?from=a&state&code`
 *      (signed out: `none=1` for the code). A sends a pass only to a sibling it lists.
 *      Where B's link was its "Sign in with A" button (`sign-in=1`), a visitor
 *      signed out on A signs in there first, on `handOff.signInPage`, which
 *      wears B's brand, and the hand-off resumes from there.
 *   3. B checks the state against its cookie, then redeems the code with A
 *      from its Worker: `POST hand-off {code, verifier, for}` answers the
 *      account's Discord id, name and avatar, and spends the pass.
 *   4. B signs in the account tied to A's (`central_id`, `HAND_OFF_TIE_SQL`):
 *      on a first visit, the account A's Discord id already signs in to here,
 *      tied now, or a new one. It lands on `to`; anything that fails lands
 *      there signed out.
 *
 * A code is spent once, within a minute, and only with the verifier B keeps in
 * its HttpOnly cookie. The state cookie means a browser only ever lands signed
 * in to a hand-off it started; a code that comes back to a browser that did not
 * start it (someone else's link) is spent at once, so it redeems nothing later.
 *
 * Every other route asks `identityOf` who is calling.
 */

import { Discord, generateCodeVerifier, generateState, OAuth2RequestError } from 'arctic'
import { json, readCookie, redirect, sameOrigin, setCookie, sitePath } from '../http'
import type { Sql } from '../d1/sql'
import { reportError } from '../errors/server'
import { base64urlJson, fromBase64urlJson, passwordHash, sha256Hex } from './crypto'
import type { Account, Session, SignInTables } from './store'
import {
  accountById,
  accountIdOf,
  accountIdOfCentral,
  issuePass,
  redeemPass,
  refreshProfile,
  saveTiedAccount,
  tieAccount,
  closeSession,
  forgetAccount,
  openSession,
  readSession,
  SESSION_MS,
  saveAccount,
  saveTestAccount,
  SIGN_IN_TABLES,
  signInTables,
  testAccountIdOf,
  testSecret
} from './store'
import { activityOrigin } from '../activity/mappings'

/** The sign-in's addresses. Matched with or without a closing slash. */
export interface AuthPaths {
  signIn: string
  callback: string
  session: string
  signOut: string
  deleteAccount: string
  /** The account's data as a file ({@link AccountExport}); unnamed, `AUTH_PATHS.exportAccount`. */
  exportAccount?: string | undefined
  /** The Discord Activity's sign-in (`AuthConfig.activity`); unnamed, `AUTH_PATHS.activity`. */
  activity?: string | undefined
  /** The test seam (`AuthConfig.testSignIn`); unnamed, `AUTH_PATHS.testSignIn`. */
  testSignIn?: string | undefined
  /** The hand-off between sibling sites (`AuthConfig.handOff`); unnamed, `AUTH_PATHS.handOff`. */
  handOff?: string | undefined
}

/** Where the sign-in lives unless a site says otherwise: under `/auth/`, each ending in a slash. */
export const AUTH_PATHS: AuthPaths = {
  signIn: '/auth/sign-in/',
  callback: '/auth/callback/',
  session: '/auth/session/',
  signOut: '/auth/sign-out/',
  deleteAccount: '/auth/delete-account/',
  exportAccount: '/auth/export-account/',
  activity: '/auth/activity/',
  testSignIn: '/auth/test-sign-in/',
  handOff: '/auth/hand-off/'
}

/** Who a Worker route's caller is. The family's Identity contract. */
export interface Identity {
  accountId: string
  /**
   * The Discord id; for a test account (no Discord), a stable stand-in, `test:`
   * and the SHA-256 of its email, which no Discord id can equal.
   */
  discordId: string
  name: string | null
  avatarUrl: string | null
  /** A Discord id `AuthConfig.adminIds` lists. */
  admin: boolean
}

/**
 * What `export-account` answers: one file a person keeps. Sessions and any
 * secret stay out, so a copy of the file is never a way into the account.
 */
export interface AccountExport {
  /** Which site's file this is: `AuthConfig.cookiePrefix`. */
  site: string
  exportedAt: string
  /** The sign-in the site keeps. */
  account: {
    accountId: string
    discordId: string | null
    name: string | null
    avatarUrl: string | null
    email: string | null
  }
  /** What the site keeps for the account (`AuthConfig.exportAccount`), by section. */
  data: Record<string, unknown>
}

/** What `session` answers when signed in. */
export interface SessionAnswer {
  /** The account's id. */
  account: string
  /** Who the account is to the site's rooms: {@link Identity.discordId}. */
  person: string
  /** Discord's display name and avatar, for the header. */
  name: string | null
  avatarUrl: string | null
}

/**
 * The family sites a site hands its visitors on to, and takes them from
 * (`AuthConfig.handOff`). Each lists the others, never itself.
 */
export interface HandOffConfig {
  /** This site's name to its siblings, e.g. `su`. */
  self: string
  /**
   * The one sibling whose accounts this site takes (`kith`): only a hand-off
   * from it signs anyone in here, and this site's accounts are tied to its.
   * Unset, the site only gives passes (the central site). A site never takes
   * from more than one, so a Discord id only ever comes from the central
   * site's own Discord sign-in, never passed along from a third site.
   */
  trusts?: string | undefined
  /**
   * Each sibling's hand-off address, by its name:
   * `{ kith: 'https://kith.town/auth/hand-off/' }`. Only `https:` addresses
   * are used, and `http://localhost` only while this site is itself on localhost.
   */
  sites: Readonly<Record<string, string>>
  /**
   * Where a visitor signed out here signs in, when a sibling's "Sign in with"
   * button sent them (`sign-in=1`): a path on this site, given `site` (the
   * sibling's name, so the page wears its brand) and `to` (the hand-off, to
   * resume once signed in). Unset, such a visitor goes back signed out.
   */
  signInPage?: string | undefined
}

/** What a site's `POST hand-off` answers for a pass redeemed: who the visitor is there. */
export interface HandOffProfile {
  /** The account's id on the site that gave the pass. */
  account: string
  /** Its Discord id, where it has one. */
  discordId: string | null
  name: string | null
  avatarUrl: string | null
}

export interface AuthConfig {
  /** The site's D1 database, as {@link Sql}. */
  sql: Sql
  /** The tables accounts and sessions live in, where the database has its own of those names. Default `SIGN_IN_TABLES`. */
  tables?: SignInTables | undefined
  /** The Discord application's OAuth client. Unset, sign-in answers 503. */
  discord?: { clientId: string; clientSecret: string } | undefined
  /** Prefix of the cookies: `su` gives `su_session` and `su_oauth`. */
  cookiePrefix: string
  /** Where a sign-in with no `to` lands. Default `/`. */
  frontDoor?: string | undefined
  /** Default {@link AUTH_PATHS}. */
  paths?: AuthPaths | undefined
  /** Default `identify` and `email`. Kith asks `identify` only. */
  scopes?: readonly string[] | undefined
  /** Comma-separated Discord ids that are admins (`ADMIN_DISCORD_IDS`). */
  adminIds?: string | undefined
  /**
   * A cookie the page's script reads after a failed sign-in (not HttpOnly),
   * holding `name=value`, e.g. `signin=failed`. Unset, nothing is marked.
   */
  failedMark?: string | undefined
  /**
   * Deletes everything the site keeps for the account before its sign-in
   * goes: `null` once done, or the answer that refuses the deletion.
   */
  removeAccount?: ((who: Identity) => Promise<Response | null>) | undefined
  /**
   * Everything else the site keeps for the account, by section, for
   * `export-account` (the counterpart of `removeAccount`), or the answer that
   * refuses the export. Leave out anything that signs in: tokens, secrets.
   * Unset, `export-account` is not served.
   */
  exportAccount?: ((who: Identity) => Promise<Record<string, unknown> | Response>) | undefined
  /**
   * Let a first sign-in take over an account made ahead under its Discord
   * username (`waitingFor`). Off by default: a username can be given up and
   * claimed by someone else before its owner first signs in.
   */
  claimWaiting?: boolean | undefined
  /** Sign-in from the Discord Activity's frame (`paths.activity`). Needs `discord`. */
  activity?: boolean | undefined
  /**
   * Whose callback Discord returns to (`AUTH_CALLBACK_ORIGIN`), when it is not
   * this origin's: a preview build's round trip goes through it.
   */
  callbackOrigin?: string | undefined
  /**
   * The host suffix of the site's preview builds, beginning with `-` or `.`,
   * on a domain only the site can serve (`-su-srd.example.workers.dev`). A
   * callback hands a round trip on only to one DNS label followed by exactly this.
   */
  previewSuffix?: string | undefined
  /**
   * The test seam (`paths.testSignIn`): accounts by email and password, with
   * no Discord. Needs `TEST_SIGN_IN_SQL`'s columns. Never on in production.
   */
  testSignIn?: boolean | undefined
  /**
   * The hand-off to and from sibling sites (`paths.handOff`). Needs
   * `HAND_OFF_SQL`'s table. With `claimWaiting`, a visitor this site has no
   * account for yet signs in with Discord instead, so an account made ahead
   * under their username is taken over, never left behind.
   */
  handOff?: HandOffConfig | undefined
  now?: (() => number) | undefined
}

export interface Auth {
  /** The answer for a sign-in request, or `null` for a path that is not one. */
  handle(request: Request): Promise<Response | null>
  /** Who the request's session cookie signs in, or `null`. Mints nothing. */
  identityOf(request: Request): Promise<Identity | null>
}

const OAUTH_TTL_S = 10 * 60
/**
 * How long a hand-off may take, from leaving for the sibling to coming back:
 * long enough to sign in there, even to make an account.
 */
const HAND_OFF_TTL_S = 30 * 60
/** A Discord id: a snowflake. */
const SNOWFLAKE = /^\d{1,20}$/
/** A session token or pass code: 32 random bytes, hex. */
const TOKEN = /^[0-9a-f]{64}$/
/** An OAuth state or PKCE verifier, as arctic makes them (base64url). */
const NONCE = /^[A-Za-z0-9_-]{16,128}$/
/** The verifier a site sends to spend a pass it will not use: no challenge is its hash. */
const SPENT = '0'.repeat(43)
/** The longest name a hand-off may bring. */
const NAME_MAX = 100
/** An avatar a hand-off brought: an `https:` address of a sane length, else `null`. */
function httpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 512) return null
  try {
    return new URL(raw).protocol === 'https:' ? raw : null
  } catch {
    return null
  }
}
/** A sibling's account id, as it may be tied here. */
const ACCOUNT = /^[A-Za-z0-9_-]{1,64}$/
/** An account made ahead for someone who has not signed in (`waitingFor`): it is nobody yet. */
const isWaiting = (discordId: string | null): boolean => discordId?.startsWith('pending:') ?? false
const FAILED_TTL_S = 60
/** Between a preview's host and the random state, in a round trip handed on. */
const STATE_HOST = '~'
/** One DNS label: what may stand before a site's preview suffix. */
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

/** Two strings compared in time that depends on their length alone. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** How a test account (no Discord) is named to the rooms. */
const TEST_SUBJECT = 'test:'
/** How any other account with no Discord (one a hand-off made) is named to the rooms. */
const ACCOUNT_SUBJECT = 'account:'
/** How long a site waits on a sibling's Worker. */
const SIBLING_TIMEOUT_MS = 5000

export { activityOrigin }

/**
 * A cookie for the Activity's frame. Discord shows it on discord.com, so the
 * frame is a third party there: the browser keeps only a cookie that is
 * `SameSite=None`, `Secure` and `Partitioned` (CHIPS), kept for discord.com alone.
 */
const activityCookie = (name: string, value: string, maxAgeS: number): string =>
  `${name}=${value}; Path=/; Max-Age=${maxAgeS}; HttpOnly; SameSite=None; Secure; Partitioned`

/** The directory a path is in, with its closing slash: `/auth/hand-off/` is in `/auth/`. */
function directoryOf(path: string): string {
  const bare = path.endsWith('/') ? path.slice(0, -1) : path
  return bare.slice(0, bare.lastIndexOf('/') + 1) || '/'
}

/** The path with its closing slash, given or not. */
const withSlash = (path: string): string => `${path.replace(/\/$/, '')}/`

/** Discord's `/users/@me`, the fields read. */
export interface DiscordUser {
  id: string
  username: string
  global_name?: string | null
  discriminator?: string
  avatar?: string | null
  email?: string | null
}

/** Discord's CDN avatar, or the default one it draws for an account without. */
export function discordAvatar(user: DiscordUser): string {
  if (user.avatar)
    return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${user.avatar.startsWith('a_') ? 'gif' : 'png'}`
  const index =
    !user.discriminator || user.discriminator === '0'
      ? Number((BigInt(user.id) >> 22n) % 6n)
      : Number(user.discriminator) % 5
  return `https://cdn.discordapp.com/embed/avatars/${index}.png`
}

interface OAuthCookie {
  state: string
  verifier: string
  to: string
}

/** What a site keeps while its visitor is away at the sibling it asked. */
interface HandOffCookie {
  state: string
  verifier: string
  /** The sibling's name. */
  from: string
  to: string
  /** A "Sign in with" button, not a link: coming back signed out is then a failure. */
  signIn?: boolean
}

/**
 * The sibling's hand-off address, when `name` is one this site lists and the
 * address is one it will use (`https:`, or `http://localhost`); else `null`.
 */
function siblingAt(handOff: HandOffConfig | undefined, name: string | null, here: URL): URL | null {
  if (!handOff || name === null || name === handOff.self) return null
  if (!Object.hasOwn(handOff.sites, name)) return null
  const raw = handOff.sites[name]
  if (typeof raw !== 'string') return null
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  const local =
    url.protocol === 'http:' && url.hostname === 'localhost' && here.hostname === 'localhost'
  if (url.protocol !== 'https:' && !local) return null
  if (url.username || url.password) return null
  url.search = ''
  url.hash = ''
  return url
}

/** Discord sign-in for one site. */
export function createAuth(config: AuthConfig): Auth {
  const given = config.paths ?? AUTH_PATHS
  // An opt-in a site turns on is answered at its default path when its own paths name none.
  const paths: AuthPaths = {
    ...given,
    exportAccount:
      given.exportAccount ?? (config.exportAccount ? AUTH_PATHS.exportAccount : undefined),
    activity: given.activity ?? (config.activity ? AUTH_PATHS.activity : undefined),
    testSignIn: given.testSignIn ?? (config.testSignIn ? AUTH_PATHS.testSignIn : undefined),
    handOff: given.handOff ?? (config.handOff ? AUTH_PATHS.handOff : undefined)
  }
  const tables = signInTables(config.tables ?? SIGN_IN_TABLES)
  const frontDoor = config.frontDoor ?? '/'
  const sessionCookie = `${config.cookiePrefix}_session`
  const oauthCookie = `${config.cookiePrefix}_oauth`
  /**
   * One cookie per hand-off, named by its state, so two at once (two tabs)
   * never overwrite each other. Only a state as arctic makes it names one.
   */
  const handOffCookie = (state: string): string => `${config.cookiePrefix}_handoff_${state}`
  // The hand-off's directory, as the OAuth cookie's: the path is matched with
  // or without its closing slash, and a cookie for `/a/b/` is not sent to `/a/b`.
  const handOffPath = paths.handOff === undefined ? '/' : directoryOf(paths.handOff)
  const oauthPath = directoryOf(paths.callback)
  const now = () => (config.now ?? Date.now)()
  const admins = new Set(
    (config.adminIds ?? '')
      .split(',')
      .map(id => id.trim())
      .filter(Boolean)
  )
  const route = new Map<string, keyof AuthPaths>(
    // Reversed, so where two names share a path the first listed (a site's own) wins.
    (Object.entries(paths) as [keyof AuthPaths, string | undefined][])
      .flatMap(([name, path]) => (path === undefined ? [] : [[withSlash(path), name] as const]))
      .reverse()
  )

  /** The rooms' name for an account: its Discord id, or a test account's stand-in. */
  const personOf = async (a: Account): Promise<string> =>
    a.discordId ??
    (a.testEmail
      ? `${TEST_SUBJECT}${await sha256Hex(a.testEmail)}`
      : `${ACCOUNT_SUBJECT}${a.accountId}`)

  const identityFor = async (a: Account): Promise<Identity> => ({
    accountId: a.accountId,
    discordId: await personOf(a),
    name: a.name,
    avatarUrl: a.avatarUrl,
    admin: a.discordId !== null && admins.has(a.discordId)
  })

  const callbackOrigin = (url: URL): string =>
    config.callbackOrigin?.replace(/\/$/, '') || url.origin

  const discordClient = (url: URL): Discord | null =>
    config.discord
      ? new Discord(
          config.discord.clientId,
          config.discord.clientSecret,
          `${callbackOrigin(url)}${paths.callback}`
        )
      : null

  const frame = (): string | null =>
    config.activity && config.discord ? activityOrigin(config.discord.clientId) : null

  /**
   * Whether a request comes from the Activity's frame: its origin, or a GET's
   * referrer (Discord's proxy passes it on; a frame's same-origin GET sends no origin).
   */
  function inActivity(request: Request): boolean {
    const origin = frame()
    if (origin === null) return false
    const sent = request.headers.get('origin')
    if (sent !== null) return sent === origin
    return (request.headers.get('referer') ?? '').startsWith(`${origin}/`)
  }

  /** A write from this site's own page, or from its Activity's frame. */
  const fromSite = (request: Request, url: URL): boolean =>
    sameOrigin(request, url) || (frame() !== null && request.headers.get('origin') === frame())

  /**
   * A GET that this site's own page (or the Activity's frame, which Discord
   * proxies on the site's behalf) or the address bar made, by its
   * `Sec-Fetch-Site`; a browser too old to send one is let through.
   */
  const fromPage = (request: Request): boolean => {
    const site = request.headers.get('sec-fetch-site')
    return site === null || site === 'same-origin' || site === 'none'
  }

  /** The session cookie as this request's browser keeps it: partitioned in the Activity's frame. */
  const sessionSet = (request: Request, url: URL, value: string, maxAgeS: number): string =>
    inActivity(request)
      ? activityCookie(sessionCookie, value, maxAgeS)
      : setCookie(url, sessionCookie, value, maxAgeS)

  /**
   * The preview a round trip started on, when it came back here instead: the
   * callback answers it there, Discord's query unchanged. `null` for a state
   * this host keeps.
   */
  function handOn(url: URL): Response | null {
    const suffix = previewSuffix()
    if (suffix === null) return null
    const state = url.searchParams.get('state') ?? ''
    const at = state.lastIndexOf(STATE_HOST)
    if (at < 0) return null
    const host = state.slice(0, at)
    // One label, then the site's own suffix: nothing else (a `/`, `#`, `@`, a
    // look-alike domain) can point the redirect at a host the site does not serve.
    if (host === url.host || !host.endsWith(suffix)) return null
    if (!LABEL.test(host.slice(0, -suffix.length))) return null
    return redirect(`https://${host}${paths.callback}${url.search}`)
  }

  /** The site's preview suffix, when it is one handing on can trust (it starts with `-` or `.`). */
  function previewSuffix(): string | null {
    const suffix = config.previewSuffix?.toLowerCase()
    return suffix && /^[-.]/.test(suffix) ? suffix : null
  }

  function failed(url: URL, on: boolean): string[] {
    const at = config.failedMark?.indexOf('=') ?? -1
    if (!config.failedMark || at < 1 || at === config.failedMark.length - 1) return []
    const name = config.failedMark.slice(0, at)
    const value = config.failedMark.slice(at + 1)
    return [setCookie(url, name, on ? value : '', on ? FAILED_TTL_S : 0, { httpOnly: false })]
  }

  function signIn(url: URL): Response {
    const discord = discordClient(url)
    if (discord === null) return new Response('Sign-in is not configured here', { status: 503 })
    // Marked whenever the callback is elsewhere: the callback's own previewSuffix decides.
    const own = callbackOrigin(url) === url.origin
    const state = own ? generateState() : `${url.host}${STATE_HOST}${generateState()}`
    const verifier = generateCodeVerifier()
    const to = sitePath(url.searchParams.get('to'), frontDoor)
    const authorize = discord.createAuthorizationURL(state, verifier, [
      ...(config.scopes ?? ['identify', 'email'])
    ])
    return redirect(authorize.href, [
      setCookie(url, oauthCookie, base64urlJson({ state, verifier, to }), OAUTH_TTL_S, {
        path: oauthPath
      })
    ])
  }

  function readOAuth(request: Request): OAuthCookie | null {
    const raw = readCookie(request, oauthCookie)
    const value = raw ? (fromBase64urlJson(raw) as Partial<OAuthCookie> | null) : null
    return value && typeof value.state === 'string' && typeof value.verifier === 'string'
      ? { state: value.state, verifier: value.verifier, to: String(value.to ?? '') }
      : null
  }

  /**
   * The Discord user's account saved (made on its first sign-in, or taken over
   * from one made ahead where `claimWaiting` says so) and a session opened: its
   * token. The browser's earlier session, if any, ends with this one's start.
   */
  async function signInAs(
    request: Request,
    user: DiscordUser,
    keepEmail: boolean
  ): Promise<string> {
    const at = now()
    const username = config.claimWaiting ? user.username : undefined
    const known = await accountIdOf(config.sql, user.id, username, tables)
    const save = (accountId: string) =>
      saveAccount(
        config.sql,
        {
          accountId,
          discordId: user.id,
          name: user.global_name || user.username,
          avatarUrl: discordAvatar(user),
          email: user.email || null
        },
        at,
        keepEmail,
        tables
      )
    let accountId = known ?? crypto.randomUUID()
    try {
      await save(accountId)
    } catch (error) {
      // A first sign-in racing another (two tabs): the other made the account.
      const made = known === null ? await accountIdOf(config.sql, user.id, undefined, tables) : null
      if (made === null) throw error
      accountId = made
      await save(accountId)
    }
    return openFresh(request, accountId, at)
  }

  /** A new session for the account; then the one the request's cookie named is closed. */
  async function openFresh(request: Request, accountId: string, at: number): Promise<string> {
    const token = await openSession(config.sql, accountId, at, tables)
    const earlier = readCookie(request, sessionCookie)
    // The new session stands even if the earlier one cannot be closed now; it expires.
    if (earlier)
      await closeSession(config.sql, earlier, tables).catch(err =>
        reportError(err, { step: 'close-earlier-session' })
      )
    return token
  }

  async function callback(request: Request, url: URL): Promise<Response> {
    const handed = handOn(url)
    if (handed !== null) return handed
    const saved = readOAuth(request)
    const clear = setCookie(url, oauthCookie, '', 0, { path: oauthPath })
    const to = sitePath(saved?.to, frontDoor)
    const code = url.searchParams.get('code')
    const discord = discordClient(url)
    // Cancelled on Discord's page, or a stale or forged round trip.
    if (!code || saved === null || saved.state !== url.searchParams.get('state') || !discord)
      return redirect(to, [clear, ...failed(url, true)])
    try {
      const tokens = await discord.validateAuthorizationCode(code, saved.verifier)
      const res = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { authorization: `Bearer ${tokens.accessToken()}` }
      })
      if (!res.ok) throw new Error(`Discord /users/@me answered ${res.status}`)
      const user = (await res.json()) as DiscordUser
      const token = await signInAs(
        request,
        user,
        !(config.scopes ?? ['identify', 'email']).includes('email')
      )
      return redirect(to, [
        clear,
        setCookie(url, sessionCookie, token, SESSION_MS / 1000),
        ...failed(url, false)
      ])
    } catch (err) {
      // Discord's refusal is named (`invalid_client` is a wrong secret), not just its stack.
      const reason =
        err instanceof OAuth2RequestError ? `: ${err.code} ${err.description ?? ''}`.trimEnd() : ''
      reportError(err, { step: 'discord-sign-in', message: `Discord sign-in failed${reason}` })
      return redirect(to, [clear, ...failed(url, true)])
    }
  }

  async function session(request: Request, url: URL): Promise<Response> {
    const raw = readCookie(request, sessionCookie)
    const signedOut = () => json(null, 401, raw ? [sessionSet(request, url, '', 0)] : [])
    if (!raw) return signedOut()
    const found = await readSession(config.sql, raw, now(), true, tables)
    if (found === null) return signedOut()
    const answer: SessionAnswer = {
      account: found.account.accountId,
      person: await personOf(found.account),
      name: found.account.name,
      avatarUrl: found.account.avatarUrl
    }
    return json(
      answer,
      200,
      found.renewed ? [sessionSet(request, url, raw, SESSION_MS / 1000)] : []
    )
  }

  const closed = (request: Request, url: URL): Response =>
    new Response(null, {
      status: 204,
      headers: { 'set-cookie': sessionSet(request, url, '', 0), 'cache-control': 'no-store' }
    })

  async function signOut(request: Request, url: URL): Promise<Response> {
    const raw = readCookie(request, sessionCookie)
    if (raw) await closeSession(config.sql, raw, tables)
    return closed(request, url)
  }

  /** Everything the account holds, then its sign-in and every session, so no cookie outlives it. */
  async function deleteAccount(request: Request, url: URL): Promise<Response> {
    const raw = readCookie(request, sessionCookie)
    const found = raw ? await readSession(config.sql, raw, now(), true, tables) : null
    if (found === null)
      return json(
        { errorMessage: 'Not signed in' },
        401,
        raw ? [sessionSet(request, url, '', 0)] : []
      )
    const refused = (await config.removeAccount?.(await identityFor(found.account))) ?? null
    if (refused !== null) return refused
    await forgetAccount(config.sql, found.account.accountId, tables)
    return closed(request, url)
  }

  /**
   * `GET export-account`: the account's file ({@link AccountExport}), as a
   * download. Read only, so a plain link starts it; the answer is never cached,
   * and another site's script cannot read it.
   */
  async function exportAccount(request: Request): Promise<Response> {
    const raw = readCookie(request, sessionCookie)
    const found = raw ? await readSession(config.sql, raw, now(), false, tables) : null
    if (found === null) return json({ errorMessage: 'Not signed in' }, 401)
    const { account } = found
    const data = (await config.exportAccount?.(await identityFor(account))) ?? {}
    if (data instanceof Response) return data
    const at = new Date(now())
    const file: AccountExport = {
      site: config.cookiePrefix,
      exportedAt: at.toISOString(),
      account: {
        accountId: account.accountId,
        discordId: account.discordId,
        name: account.name,
        avatarUrl: account.avatarUrl,
        email: account.email ?? account.testEmail ?? null
      },
      data
    }
    const day = file.exportedAt.slice(0, 10)
    return new Response(JSON.stringify(file, null, 2), {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': `attachment; filename="${config.cookiePrefix}-account-${day}.json"`,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff'
      }
    })
  }

  /** `GET activity`: the client id the Activity's SDK starts with, or 503 unset. */
  function activityClient(): Response {
    if (!config.discord) return new Response('Sign-in is not configured here', { status: 503 })
    return json({ clientId: config.discord.clientId })
  }

  /**
   * `POST activity {code}`: the code the SDK's `authorize` gave, traded with
   * Discord (an Activity's code has no redirect), the account saved and a
   * session opened in the frame's partitioned cookie. Answers Discord's access
   * token, which the SDK's `authenticate` takes. A refused code is a 401, and
   * nothing is saved.
   */
  async function activityToken(request: Request): Promise<Response> {
    if (!config.discord) return new Response('Sign-in is not configured here', { status: 503 })
    const body = (await request.json().catch(() => null)) as { code?: unknown } | null
    const code = body?.code
    if (typeof code !== 'string' || code === '') return json({ errorMessage: 'No code' }, 400)
    const refused = (): Response => json({ errorMessage: 'Discord refused the sign-in' }, 401)
    const { clientId, clientSecret } = config.discord
    let accessToken: string
    let user: DiscordUser
    try {
      const traded = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'authorization_code',
          code
        })
      })
      if (!traded.ok) throw new Error(`Discord refused the Activity's code: ${traded.status}`)
      const given = ((await traded.json()) as { access_token?: unknown }).access_token
      if (typeof given !== 'string' || given === '')
        throw new Error('Discord gave the Activity no access token')
      accessToken = given
      const res = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { authorization: `Bearer ${accessToken}` }
      })
      if (!res.ok) throw new Error(`Discord /users/@me answered ${res.status}`)
      user = (await res.json()) as DiscordUser
    } catch (err) {
      reportError(err, { step: 'activity-sign-in' })
      return refused()
    }
    let token: string
    try {
      // The Activity asks `identify` only: a saved email stays.
      token = await signInAs(request, user, true)
    } catch (err) {
      reportError(err, { step: 'activity-sign-in', message: 'Activity sign-in could not be saved' })
      return json({ errorMessage: 'Sign-in failed' }, 500)
    }
    return json({ accessToken }, 200, [activityCookie(sessionCookie, token, SESSION_MS / 1000)])
  }

  /**
   * The test seam: `signUp` makes the account (and refuses one that exists, so
   * a run never inherits another's data); `signIn` returns to one with the same
   * password.
   */
  async function testSignIn(request: Request, url: URL): Promise<Response> {
    const body = (await request.json().catch(() => null)) as {
      email?: unknown
      password?: unknown
      flow?: unknown
    } | null
    const { email, password, flow } = body ?? {}
    if (typeof email !== 'string' || typeof password !== 'string' || email === '')
      return new Response('email and password', { status: 400 })
    const secret = await passwordHash(password, email)
    const existing = await testSecret(config.sql, email, tables)
    const matches = typeof existing === 'string' && sameText(existing, secret)
    if (flow === 'signIn' ? !matches : existing !== undefined)
      return new Response(flow === 'signIn' ? 'Invalid credentials' : 'Account exists', {
        status: flow === 'signIn' ? 401 : 409
      })
    const at = now()
    const accountId = (await testAccountIdOf(config.sql, email, tables)) ?? crypto.randomUUID()
    try {
      await saveTestAccount(config.sql, { accountId, email, secret }, at, tables)
    } catch (error) {
      // Two sign-ups for one email at once: the other made it.
      const made =
        flow !== 'signIn' &&
        (await testSecret(config.sql, email, tables).catch(() => undefined)) !== undefined
      if (made) return new Response('Account exists', { status: 409 })
      throw error
    }
    const token = await openFresh(request, accountId, at)
    return new Response(null, {
      status: 204,
      headers: { 'set-cookie': sessionSet(request, url, token, SESSION_MS / 1000) }
    })
  }

  /** Whether the request's cookie names a live session here. Renews nothing. */
  async function signedInHere(request: Request): Promise<Session | null> {
    const raw = readCookie(request, sessionCookie)
    return raw ? await readSession(config.sql, raw, now(), false, tables) : null
  }

  /** `GET hand-off`: whichever step the query names. */
  function handOffGet(request: Request, url: URL): Promise<Response> {
    const query = url.searchParams
    if (query.has('for')) return giveHandOff(request, url)
    if (query.has('state')) return arrive(request, url)
    return leaveForSibling(request, url)
  }

  /**
   * Step 1, on the site the link goes to: `?from=<sibling>&to=<path>`. Signed in
   * here already, or from a sibling this site does not list: straight to `to`.
   */
  async function leaveForSibling(request: Request, url: URL): Promise<Response> {
    const to = sitePath(url.searchParams.get('to'), frontDoor)
    const from = url.searchParams.get('from')
    const sibling = siblingAt(config.handOff, from, url)
    if (
      sibling === null ||
      from === null ||
      config.handOff === undefined ||
      from !== config.handOff.trusts
    )
      return redirect(to)
    if ((await signedInHere(request)) !== null) return redirect(to)
    const state = generateState()
    const verifier = generateCodeVerifier()
    sibling.searchParams.set('for', config.handOff.self)
    sibling.searchParams.set('state', state)
    sibling.searchParams.set('challenge', await sha256Hex(verifier))
    // A "Sign in with" button, not a link: a sibling may ask the visitor to sign in.
    const signIn = url.searchParams.get('sign-in') === '1'
    if (signIn) sibling.searchParams.set('sign-in', '1')
    const saved: HandOffCookie = { state, verifier, from, to, ...(signIn ? { signIn } : {}) }
    return redirect(sibling.href, [
      setCookie(url, handOffCookie(state), base64urlJson(saved), HAND_OFF_TTL_S, {
        path: handOffPath
      })
    ])
  }

  /**
   * Step 2, on the site the visitor is signed in to: `?for=<sibling>&state&challenge`.
   * A pass for a Discord account goes back to the sibling; anyone else goes
   * back with `none`. A sibling this site does not list gets nothing.
   */
  async function giveHandOff(request: Request, url: URL): Promise<Response> {
    const query = url.searchParams
    const audience = query.get('for')
    const back = siblingAt(config.handOff, audience, url)
    const state = query.get('state') ?? ''
    const challenge = query.get('challenge') ?? ''
    if (back === null || audience === null || !NONCE.test(state) || !TOKEN.test(challenge))
      return new Response('Not a hand-off this site gives', { status: 400 })
    back.searchParams.set('from', config.handOff?.self ?? '')
    back.searchParams.set('state', state)
    // Echoed, so the sibling can say a button's sign-in failed even without its cookie.
    if (query.get('sign-in') === '1') back.searchParams.set('sign-in', '1')
    const found = await signedInHere(request)
    if (found !== null && !isWaiting(found.account.discordId)) {
      const code = await issuePass(
        config.sql,
        { accountId: found.account.accountId, audience, challenge },
        now(),
        tables
      )
      back.searchParams.set('code', code)
    } else {
      const page = config.handOff?.signInPage
      if (found === null && page !== undefined && query.get('sign-in') === '1') {
        const resume = `${url.pathname}${url.search}`
        return redirect(
          `${sitePath(page, frontDoor)}?${new URLSearchParams({ site: audience, to: resume })}`
        )
      }
      back.searchParams.set('none', '1')
    }
    return redirect(back.href)
  }

  function readHandOff(request: Request, state: string): HandOffCookie | null {
    if (!NONCE.test(state)) return null
    const raw = readCookie(request, handOffCookie(state))
    const value = raw ? (fromBase64urlJson(raw) as Partial<HandOffCookie> | null) : null
    return value &&
      typeof value.state === 'string' &&
      typeof value.verifier === 'string' &&
      typeof value.from === 'string'
      ? {
          state: value.state,
          verifier: value.verifier,
          from: value.from,
          to: String(value.to ?? ''),
          ...(value.signIn === true ? { signIn: true } : {})
        }
      : null
  }

  /**
   * Step 3 and 4, back on the site the link went to: `?state&code` (or `none`).
   * The code is redeemed with the sibling the cookie names, never one the query
   * names, and the visitor lands on `to`, signed in where it all held.
   */
  async function arrive(request: Request, url: URL): Promise<Response> {
    const state = url.searchParams.get('state') ?? ''
    const saved = readHandOff(request, state)
    // Only this hand-off's own cookie is cleared; another tab's stays.
    const clear = NONCE.test(state)
      ? setCookie(url, handOffCookie(state), '', 0, { path: handOffPath })
      : setCookie(url, handOffCookie('none'), '', 0, { path: handOffPath })
    const to = sitePath(saved?.to, frontDoor)
    const code = url.searchParams.get('code') ?? ''
    const sibling = siblingAt(config.handOff, saved?.from ?? null, url)
    // A "Sign in with" button that comes back signed out is marked failed
    // (`failedMark`); a plain link only lands, whatever went wrong. The sibling
    // echoes the button's ask, so a lost cookie still knows it.
    // A stranger's link can show the message too, but never sign anyone in or out.
    const button = saved?.signIn === true || url.searchParams.get('sign-in') === '1'
    const backSignedOut = (): Response =>
      redirect(to, [clear, ...(button ? failed(url, true) : [])])
    if (saved !== null && !TOKEN.test(code) && url.searchParams.get('none') === '1')
      return backSignedOut()
    if (
      saved === null ||
      sibling === null ||
      config.handOff === undefined ||
      saved.from !== config.handOff.trusts ||
      !sameText(saved.state, state) ||
      !TOKEN.test(code)
    ) {
      // A pass this browser did not ask for (another's state, or none): spent
      // now, so the code, if it is ever seen, redeems nothing.
      if (TOKEN.test(code))
        await spend(siblingAt(config.handOff, config.handOff?.trusts ?? null, url), code)
      return backSignedOut()
    }
    let profile: HandOffProfile
    // Saved as `<sibling>:<its account id>`, so two siblings' ids never meet.
    const central = `${saved.from}:`
    try {
      const res = await fetch(sibling.href, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ code, verifier: saved.verifier, for: config.handOff.self }),
        redirect: 'manual',
        signal: AbortSignal.timeout(SIBLING_TIMEOUT_MS)
      })
      if (!res.ok) throw new Error(`${saved.from}'s hand-off answered ${res.status}`)
      const body = (await res.json()) as Partial<HandOffProfile> | null
      if (typeof body?.account !== 'string' || !ACCOUNT.test(body.account))
        throw new Error(`${saved.from}'s hand-off named no account`)
      const discordId = typeof body.discordId === 'string' ? body.discordId : null
      if (discordId !== null && !SNOWFLAKE.test(discordId))
        throw new Error(`${saved.from}'s hand-off named a Discord id that is not one`)
      profile = {
        account: body.account,
        discordId,
        name: typeof body.name === 'string' && body.name.length <= NAME_MAX ? body.name : null,
        avatarUrl: httpsUrl(body.avatarUrl)
      }
    } catch (err) {
      reportError(err, { step: 'hand-off', message: 'Hand-off from a sibling site failed' })
      return backSignedOut()
    }
    try {
      const at = now()
      const centralId = `${central}${profile.account}`
      const accountId = await tiedAccount(centralId, profile, at)
      if (accountId === 'discord') {
        // An account made ahead waits for its owner's username, which only
        // Discord gives: a first visit to such a site signs in with Discord.
        if (discordClient(url) === null) return backSignedOut()
        return redirect(`${paths.signIn}?${new URLSearchParams({ to })}`, [clear])
      }
      const token = await openFresh(request, accountId, at)
      return redirect(to, [
        clear,
        ...failed(url, false),
        setCookie(url, sessionCookie, token, SESSION_MS / 1000)
      ])
    } catch (err) {
      reportError(err, { step: 'hand-off', message: 'Hand-off sign-in could not be saved' })
      return backSignedOut()
    }
  }

  /**
   * The account here tied to the sibling's: the account its Discord id signs in
   * to here, tied now if it was not; else the one already tied; else a new one.
   * A blank name or avatar from the sibling never wipes a saved one, and a
   * Discord id is never added to an account that has none, so its name to the
   * rooms (`account:<id>`) never changes under it.
   * `discord` where a first visit must sign in with Discord (`claimWaiting`).
   */
  async function tiedAccount(
    centralId: string,
    profile: HandOffProfile,
    at: number
  ): Promise<string | 'discord'> {
    const tied = await accountIdOfCentral(config.sql, centralId, tables)
    const byDiscord =
      profile.discordId === null
        ? null
        : await accountIdOf(config.sql, profile.discordId, undefined, tables)
    if (tied !== null && (byDiscord === null || byDiscord === tied)) {
      await refreshProfile(config.sql, tied, profile, at, tables)
      return tied
    }
    if (byDiscord !== null) {
      // The Discord id is who it is: an earlier tie moves to the account that
      // signs in with it (a sibling account deleted and made again, or one
      // that has since added Discord). The account left untied is reported,
      // so what it holds can be merged by hand.
      if (tied !== null)
        reportError(new Error(`Hand-off: ${centralId} moved from ${tied} to ${byDiscord}`), {
          step: 'hand-off'
        })
      await tieAccount(config.sql, byDiscord, centralId, tables)
      await refreshProfile(config.sql, byDiscord, profile, at, tables)
      return byDiscord
    }
    if (profile.discordId !== null && config.claimWaiting) return 'discord'
    const accountId = crypto.randomUUID()
    try {
      await saveTiedAccount(config.sql, { accountId, centralId, ...profile }, at, tables)
      return accountId
    } catch (error) {
      // A first hand-off racing another (two tabs): the other made the account.
      const made = await accountIdOfCentral(config.sql, centralId, tables)
      if (made === null) throw error
      return made
    }
  }

  /** A pass redeemed with no verifier that can match it, so the sibling spends it. */
  async function spend(sibling: URL | null, code: string): Promise<void> {
    if (sibling === null || config.handOff === undefined) return
    await fetch(sibling.href, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ code, verifier: SPENT, for: config.handOff.self }),
      redirect: 'manual',
      signal: AbortSignal.timeout(SIBLING_TIMEOUT_MS)
    }).catch(err => reportError(err, { step: 'hand-off', message: 'Could not spend a pass' }))
  }

  /**
   * `POST hand-off {code, verifier, for}`: a sibling's Worker redeeming a pass
   * this site gave. Spent whatever the answer; answered only for the sibling it
   * was given to, with the verifier whose challenge it holds.
   */
  async function redeem(request: Request): Promise<Response> {
    const refused = (): Response => json({ errorMessage: 'No such pass' }, 401)
    const body = (await request.json().catch(() => null)) as {
      code?: unknown
      verifier?: unknown
      for?: unknown
    } | null
    const { code, verifier } = body ?? {}
    const audience = body?.for
    if (
      typeof code !== 'string' ||
      typeof verifier !== 'string' ||
      typeof audience !== 'string' ||
      !TOKEN.test(code) ||
      !NONCE.test(verifier)
    )
      return json({ errorMessage: 'code, verifier and for' }, 400)
    const pass = await redeemPass(config.sql, code, now(), tables)
    if (
      pass === null ||
      pass.audience !== audience ||
      !sameText(pass.challenge, await sha256Hex(verifier))
    )
      return refused()
    const account = await accountById(config.sql, pass.accountId, tables)
    if (account === null || isWaiting(account.discordId)) return refused()
    const discordId = account.discordId
    const answer: HandOffProfile = {
      account: account.accountId,
      discordId: discordId !== null && SNOWFLAKE.test(discordId) ? discordId : null,
      name: account.name,
      avatarUrl: account.avatarUrl
    }
    return new Response(JSON.stringify(answer), {
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
    })
  }

  return {
    async handle(request) {
      const url = new URL(request.url)
      const get = request.method === 'GET'
      const post = request.method === 'POST'
      const postOnly = (allow = 'POST'): Response =>
        new Response('Method Not Allowed', { status: 405, headers: { allow } })
      const guarded = (run: () => Promise<Response>): Promise<Response> =>
        fromSite(request, url) ? run() : Promise.resolve(new Response('Forbidden', { status: 403 }))
      // HEAD and OPTIONS stay the site's to answer, on every path.
      if (request.method === 'HEAD' || request.method === 'OPTIONS') return null
      switch (route.get(withSlash(url.pathname))) {
        case 'signIn':
          return get ? signIn(url) : null
        case 'callback':
          return get ? callback(request, url) : null
        case 'session':
          return get ? session(request, url) : null
        case 'signOut':
          return post ? guarded(() => signOut(request, url)) : postOnly()
        case 'deleteAccount':
          return post ? guarded(() => deleteAccount(request, url)) : postOnly()
        case 'exportAccount':
          if (!config.exportAccount) return null
          if (!get) return postOnly('GET')
          return fromPage(request)
            ? exportAccount(request)
            : new Response('Forbidden', { status: 403 })
        case 'activity':
          if (!config.activity) return null
          if (get) return activityClient()
          return post ? guarded(() => activityToken(request)) : postOnly('GET, POST')
        case 'testSignIn':
          if (!config.testSignIn) return null
          return post ? guarded(() => testSignIn(request, url)) : postOnly()
        case 'handOff':
          if (!config.handOff) return null
          // A site that takes hand-offs from the central site gives none: it
          // keeps no passes, and answers neither step of giving.
          if (config.handOff.trusts !== undefined && (post || url.searchParams.has('for')))
            return new Response('Not Found', { status: 404 })
          // The POST is the sibling's Worker, which sends no Origin: the
          // pass's verifier is what it shows instead.
          if (get) return handOffGet(request, url)
          return post ? redeem(request) : postOnly('GET, POST')
        default:
          return null
      }
    },
    async identityOf(request) {
      const raw = readCookie(request, sessionCookie)
      if (!raw) return null
      // Never renews: only the session route sets the cookie again.
      const found = await readSession(config.sql, raw, now(), false, tables)
      return found === null ? null : await identityFor(found.account)
    }
  }
}
