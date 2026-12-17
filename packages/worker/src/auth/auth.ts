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

import {
  decodeIdToken,
  Discord,
  Google,
  generateCodeVerifier,
  generateState,
  OAuth2RequestError
} from 'arctic'
import { json, readCookie, redirect, sameOrigin, setCookie, sitePath } from '../http'
import type { Sql } from '../d1/sql'
import { reportError } from '../errors/server'
import { base64urlJson, fromBase64urlJson, passwordHash, randomToken, sha256Hex } from './crypto'
import type { Limit, LinkKind, Mailer } from './password'
import {
  checkPassword,
  hashPassword,
  LIMITS,
  linkMail,
  markVerified,
  normalEmail,
  openLink,
  overLimit,
  passwordAccount,
  passwordProblem,
  sameText,
  savePasswordAccount,
  setPassword,
  storedHash,
  useLink
} from './password'
import type { Account, Attached, LinkColumn, Session, SignInTables } from './store'
import {
  accountById,
  personOfAccount,
  accountIdOf,
  accountIdOfCentral,
  issuePass,
  redeemPass,
  refreshProfile,
  saveTiedAccount,
  tieAccount,
  attachSignIn,
  detachSignIn,
  googleAccountIdOf,
  linkedAccountIdOf,
  saveGoogleAccount,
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
  testSecret,
  waitingFor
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
  /** Email-and-password sign-in's routes (`AuthConfig.password`); unnamed, `AUTH_PATHS`'s. */
  signUp?: string | undefined
  passwordSignIn?: string | undefined
  forgotPassword?: string | undefined
  resetPassword?: string | undefined
  verifyEmail?: string | undefined
  changePassword?: string | undefined
  /** The hand-off between sibling sites (`AuthConfig.handOff`); unnamed, `AUTH_PATHS.handOff`. */
  handOff?: string | undefined
  /** Google sign-in (`AuthConfig.google`); unnamed, `AUTH_PATHS`'s. */
  googleSignIn?: string | undefined
  googleCallback?: string | undefined
  /** Taking an attached sign-in off (with `password` or `google`); unnamed, `AUTH_PATHS.detach`. */
  detach?: string | undefined
  /**
   * The folder of a site's own sign-in routes relayed to the central site
   * (`HandOffConfig.relay`): `sign-in/`, `sign-up/`, `forgot/` and `reset/`
   * under it. Unnamed, `AUTH_PATHS.relay`.
   */
  relay?: string | undefined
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
  signUp: '/auth/sign-up/',
  passwordSignIn: '/auth/password/sign-in/',
  forgotPassword: '/auth/password/forgot/',
  resetPassword: '/auth/password/reset/',
  verifyEmail: '/auth/email/verify/',
  changePassword: '/auth/password/change/',
  handOff: '/auth/hand-off/',
  googleSignIn: '/auth/google/sign-in/',
  googleCallback: '/auth/google/callback/',
  detach: '/auth/detach/',
  relay: '/auth/relay/'
}

/** Who issues Google's ID tokens. */
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com']

/** Whether an ID token's `aud` (a string or a list) names this client. */
const audienceIs = (aud: unknown, azp: unknown, clientId: string): boolean =>
  // Where an authorized party is named, it is this client (OpenID Connect §3.1.3.7).
  (azp === undefined || azp === clientId) &&
  (aud === clientId ||
    (Array.isArray(aud) && aud.includes(clientId) && (aud.length === 1 || azp === clientId)))

/** The Google routes, which answer only where `AuthConfig.google` is set. */
const GOOGLE_ROUTES = [
  'googleSignIn',
  'googleCallback'
] as const satisfies readonly (keyof AuthPaths)[]

/** The password routes, which answer only where `AuthConfig.password` is set. */
const PASSWORD_ROUTES = [
  'signUp',
  'passwordSignIn',
  'forgotPassword',
  'resetPassword',
  'verifyEmail',
  'changePassword'
] as const satisfies readonly (keyof AuthPaths)[]

/** Who a Worker route's caller is. The family's Identity contract. */
export interface Identity {
  accountId: string
  /**
   * The Discord id. For an account with none, a stable stand-in no Discord id
   * can equal: a test account's is `test:` and the SHA-256 of its email; an
   * email-and-password account's is `account:` and its account id. Only
   * {@link isDiscordId} ones may go to Discord or Kith.
   */
  discordId: string
  name: string | null
  avatarUrl: string | null
  /** A Discord id `AuthConfig.adminIds` lists. */
  admin: boolean
  /**
   * For an account that signs in by email and password: whether its address
   * is confirmed. Anyone can sign up with an address they do not own, so a
   * route that trusts the address (mails it, shows it) checks this first.
   */
  emailVerified?: boolean | undefined
  /**
   * The account's real Discord id, wherever it signs in with one: born with it
   * (then the same as `discordId`) or attached later, which leaves `discordId`
   * as `account:<id>`. `null` with none. What goes to Discord, bots and Kith.
   */
  discord?: string | null | undefined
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
  /** The address it signs in with by password, where it has one. */
  email?: string | undefined
  /** Whether that address is confirmed (a link sent to it was opened). */
  emailVerified?: boolean | undefined
  /**
   * How the account signs in, for an account page that offers to attach the
   * rest. `google` and `password` only where the site has their columns.
   */
  methods?: { discord: boolean; google?: boolean; password?: boolean } | undefined
}

/** Email-and-password sign-in, for a site that turns it on. */
export interface PasswordConfig {
  /** The site's name, as the emails say it: `SalvageUnion.io`. */
  site: string
  /** Sends the reset and confirm emails. Unset, forgot-password answers 503 and no confirm email goes. */
  mail?: Mailer | undefined
  /**
   * The site's own pages: the emails link to `reset` and `verify`, each
   * reading `?token=` (default `/reset-password/` and `/verify-email/`).
   * `signIn`, where set, is where a Discord or Google sign-in a new password
   * took off comes back to (with `?to=`), so the page can say so.
   */
  pages?:
    | { reset?: string | undefined; verify?: string | undefined; signIn?: string | undefined }
    | undefined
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
   * Name an account tied to the trusted site's, with no Discord, as that site
   * does (`account:<its account id>`), so the person is one and the same on
   * both (`personOfAccount`). Unset, it is `account:<this site's account id>`.
   * Turning it on renames such accounts already tied: a site moves what they
   * saved, or checks there is none, first.
   */
  centralNames?: boolean | undefined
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
  /**
   * On a site that takes hand-offs: its own sign-in page, a path here. A
   * "Sign in" button (`sign-in=1`) then signs a visitor in at once when they
   * are signed in on the trusted site, and otherwise brings them back here to
   * sign in on this page, in this site's look, never the trusted site's.
   */
  ownSignIn?: string | undefined
  /**
   * On a site that takes hand-offs: how its Worker reaches the trusted site's
   * {@link Auth.relay}, over a service binding (`env.KITH.fetch`). With it the
   * site answers its own sign-in routes (`paths.relay`) for an account kept
   * there: email and password checked server to server, and the visitor signed
   * in here by a pass, as a hand-off does. The binding itself (`relay:
   * env.KITH`): the kit makes each request, with the visitor's address in
   * {@link RELAY_CALLER_HEADER} for the trusted site's rate limits.
   */
  relay?: { fetch(request: Request): Promise<Response> } | undefined
  /**
   * On the central site: where a visitor signed out here signs in when a
   * sibling's "Continue with Discord" or "Continue with Google" sent them
   * (`sign-in=discord|google`), as a path that reads `to`; they come straight
   * back to the hand-off, never seeing a page of this site. Unset, this
   * site's own Discord and Google sign-in routes.
   */
  providers?: Readonly<Partial<Record<'discord' | 'google', string>>> | undefined
  /**
   * On the central site: the sibling's pages its relayed emails link to, given
   * `?token=`: `signIn` confirms an address (by signing in there with it),
   * `reset` sets a new password. Default `/sign-in/` and `/reset-password/`.
   */
  relayPages?: Readonly<{ signIn: string; reset: string }> | undefined
}

/** The sign-in routes a site relays to the central site (`HandOffConfig.relay`). */
export type RelayRoute = 'sign-in' | 'sign-up' | 'forgot' | 'reset'

/** The relayed routes, by the last folder of their path. */
export const RELAY_ROUTES: readonly RelayRoute[] = ['sign-in', 'sign-up', 'forgot', 'reset']

/**
 * The header a relaying site names its visitor's address in, for the central
 * site's rate limits. Trusted only because a service binding is the one way to
 * {@link Auth.relay}: never answer it from the internet.
 */
export const RELAY_CALLER_HEADER = 'relay-caller'

/** What a site's `POST hand-off` answers for a pass redeemed: who the visitor is there. */
export interface HandOffProfile {
  /** The account's id on the site that gave the pass. */
  account: string
  /** Its Discord id, where it was born with one. */
  discordId: string | null
  /**
   * A Discord attached to it, born without one. Only ever a route: the site
   * sends a visitor with one it knows to Discord sign-in, and never ties or
   * saves it (a new password on the giving site can take it off).
   */
  attachedDiscord?: string | null | undefined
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
   * Email-and-password sign-in: create account, sign in, forgot and reset
   * password, confirm email, change password. Needs `PASSWORD_SIGN_IN_SQL`'s
   * columns and tables, and `LINKED_DISCORD_SQL`'s column. Every route is
   * rate-limited per caller and per address.
   */
  password?: PasswordConfig | undefined
  /**
   * The hand-off to and from sibling sites (`paths.handOff`). Needs
   * `HAND_OFF_SQL`'s table. With `claimWaiting`, a visitor this site has no
   * account for yet signs in with Discord instead, so an account made ahead
   * under their username is taken over, never left behind.
   */
  handOff?: HandOffConfig | undefined
  /**
   * Google sign-in (OpenID Connect with PKCE): `GET google/sign-in?to=`, back
   * through `google/callback`. Needs `GOOGLE_SIGN_IN_SQL`'s and `LINKED_DISCORD_SQL`'s columns. Its
   * redirect URI is this origin's `paths.googleCallback`, listed in the Google
   * client. Unset, the routes are not answered.
   */
  google?: { clientId: string; clientSecret: string } | undefined
  now?: (() => number) | undefined
}

/** The slice of a Worker's `ExecutionContext` the sign-in uses. */
export interface WaitUntil {
  waitUntil(promise: Promise<unknown>): void
}

export interface Auth {
  /** The answer for a sign-in request, or `null` for a path that is not one. */
  /**
   * `ctx`: the Worker's. Forgot-password needs it, to send its email after
   * answering, so the answer takes as long whether an account uses the address
   * or not; without it that route answers 500.
   */
  handle(request: Request, ctx?: WaitUntil): Promise<Response | null>
  /** Who the request's session cookie signs in, or `null`. Mints nothing. */
  identityOf(request: Request): Promise<Identity | null>
  /**
   * On the central site, a sibling's relayed sign-in (`HandOffConfig.relay`):
   * `POST <any folder>/<route>/` with the sibling's JSON body plus `challenge`,
   * and its visitor's address in {@link RELAY_CALLER_HEADER}. `site` is the
   * sibling's name, as the binding that reached this says, never as the request
   * does. A sign-in or a reset answers `{code}`, a pass for that sibling bound
   * to the challenge; a sign-up 202 (confirm the address, then sign in);
   * forgot 204. Only ever behind a service binding.
   */
  relay(request: Request, ask: { site: string; ctx?: WaitUntil | undefined }): Promise<Response>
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
/** Whether a picture address is one Google serves account pictures from. */
function isGooglePicture(url: string): boolean {
  try {
    return new URL(url).hostname.endsWith('.googleusercontent.com')
  } catch {
    return false
  }
}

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

/**
 * Whether an {@link Identity.discordId} is a real Discord id, not the stand-in
 * of an account with no Discord. Check it before sending one to Discord or Kith.
 */
export const isDiscordId = (id: string): boolean => /^\d{15,25}$/.test(id)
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
  /** Attach this sign-in to the signed-in account instead of signing in with it. */
  link?: boolean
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
  /** What the button asked the sibling for (`sign-in=`): `here`, `discord` or `google`; unset, `1`. */
  ask?: SignInAsk
}

/** The relayed route a path ends in (`…/sign-in/`), or `null`. */
function relayRouteOf(pathname: string): RelayRoute | null {
  const last = pathname.replace(/\/+$/, '').split('/').pop() ?? ''
  return (RELAY_ROUTES as readonly string[]).includes(last) ? (last as RelayRoute) : null
}

/** What a hand-off's `sign-in=` asks of the site giving it. */
type SignInAsk = '1' | 'here' | 'discord' | 'google'
const signInAsk = (raw: string | null): SignInAsk | null =>
  raw === '1' || raw === 'here' || raw === 'discord' || raw === 'google' ? raw : null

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
/**
 * The cookie a page reads after `?link=1` (not HttpOnly, a minute): `attached`,
 * `already`, `taken` (another account signs in with it), `has-other` (this
 * account has a different one), `waiting`, `signed-out`, `stale` (signed in
 * too long ago: sign in again first) or `failed`. A plain sign-in sets it to
 * `taken-off` when the Google or Discord was taken off its account by a new
 * password: the owner signs in another way and attaches it again.
 */
const LINKED_COOKIE = 'linked'

/** How long after signing in a browser may attach or detach a sign-in. */
const FRESH_S = 10 * 60

/** How long a Google or Discord taken off by a new password makes no new account. */
const TAKEN_OFF_MS = 30 * 24 * 60 * 60 * 1000

/** A sign-in with a Google or Discord a new password took off its account. */
class TakenOff extends Error {}

/** A sign-in whose way in came off (or whose password changed) while it was opening. */
class NoLongerHeld extends Error {}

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
    ...Object.fromEntries(
      PASSWORD_ROUTES.map(name => [
        name,
        given[name] ?? (config.password ? AUTH_PATHS[name] : undefined)
      ])
    ),
    handOff: given.handOff ?? (config.handOff ? AUTH_PATHS.handOff : undefined),
    detach: given.detach ?? (config.password || config.google ? AUTH_PATHS.detach : undefined),
    ...Object.fromEntries(
      GOOGLE_ROUTES.map(name => [
        name,
        given[name] ?? (config.google ? AUTH_PATHS[name] : undefined)
      ])
    )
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
  const googleCookie = `${config.cookiePrefix}_google`
  /** The Google state cookie's path: its callback's folder, wherever the site puts it. */
  const googlePath = directoryOf(paths.googleCallback ?? AUTH_PATHS.googleCallback ?? '/')
  const linkedCookie = `${config.cookiePrefix}_${LINKED_COOKIE}`
  const freshCookie = `${config.cookiePrefix}_fresh`

  /**
   * Set beside every new session, where the site keeps one-time tokens: proof,
   * for {@link FRESH_S}, that this browser just signed in, which attaching or
   * detaching a sign-in asks for. A random token the server holds (hashed)
   * with its account and expiry, so a stolen session cookie cannot forge one.
   */
  async function freshSet(url: URL, accountId: string): Promise<string[]> {
    if (!config.password && !config.google) return []
    const token = randomToken()
    const at = now()
    try {
      await config.sql.run(
        "delete from sign_in_tokens where account_id = ? and kind = 'fresh' and expires_at <= ?",
        accountId,
        at
      )
      await config.sql.run(
        "insert into sign_in_tokens (id, account_id, kind, expires_at) values (?, ?, 'fresh', ?)",
        await sha256Hex(token),
        accountId,
        at + FRESH_S * 1000
      )
    } catch (err) {
      // The sign-in stands; only attaching waits for the next one.
      reportError(err, { step: 'fresh-sign-in' })
      return []
    }
    return [setCookie(url, freshCookie, token, FRESH_S)]
  }

  /** Whether this browser signed in to this account within {@link FRESH_S}, by the server's clock. */
  async function isFresh(request: Request, accountId: string): Promise<boolean> {
    const fresh = readCookie(request, freshCookie)
    if (!fresh || !/^[0-9a-f]{64}$/.test(fresh)) return false
    const row = await config.sql.first<{ account_id: string }>(
      "select account_id from sign_in_tokens where id = ? and kind = 'fresh' and account_id = ? and expires_at > ?",
      await sha256Hex(fresh),
      accountId,
      now()
    )
    return row !== null
  }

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

  /** The rooms' name for an account (`personOfAccount`): tied to the central site's, its name there. */
  const personOf = (a: Account): Promise<string> =>
    personOfAccount(a, config.handOff?.centralNames ? config.handOff.trusts : undefined)

  const identityFor = async (a: Account): Promise<Identity> => ({
    accountId: a.accountId,
    discordId: await personOf(a),
    name: a.name,
    avatarUrl: a.avatarUrl,
    admin: a.discordId !== null && admins.has(a.discordId),
    ...(a.passwordEmail ? { emailVerified: a.emailVerifiedAt != null } : {}),
    discord: realDiscord(a)
  })

  /** The real Discord id the account signs in with, born with it or attached; `null` with none. */
  function realDiscord(a: Account): string | null {
    if (a.discordId !== null && !a.discordId.startsWith('pending:')) return a.discordId
    return a.linkedDiscordId ?? null
  }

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
    const link = url.searchParams.get('link') === '1'
    const authorize = discord.createAuthorizationURL(state, verifier, [
      ...(config.scopes ?? ['identify', 'email'])
    ])
    return redirect(authorize.href, [
      setCookie(
        url,
        oauthCookie,
        base64urlJson({ state, verifier, to, ...(link ? { link } : {}) }),
        OAUTH_TTL_S,
        { path: oauthPath }
      )
    ])
  }

  function readOAuth(request: Request): OAuthCookie | null {
    const raw = readCookie(request, oauthCookie)
    const value = raw ? (fromBase64urlJson(raw) as Partial<OAuthCookie> | null) : null
    return value && typeof value.state === 'string' && typeof value.verifier === 'string'
      ? {
          state: value.state,
          verifier: value.verifier,
          to: String(value.to ?? ''),
          ...(value.link === true ? { link: true } : {})
        }
      : null
  }

  /** The link outcome cookie a page reads once. */
  const linked = (url: URL, outcome: Attached | 'signed-out' | 'stale' | 'taken-off'): string =>
    setCookie(url, linkedCookie, outcome, FAILED_TTL_S, { httpOnly: false })

  /**
   * `?link=1`'s end: the provider's id attached to the account this browser is
   * signed in to, its session kept. Never signs in or merges anyone.
   */
  async function attachTo(
    request: Request,
    column: LinkColumn,
    id: string,
    username?: string
  ): Promise<Attached | 'signed-out' | 'stale'> {
    const raw = readCookie(request, sessionCookie)
    const found = raw ? await readSession(config.sql, raw, now(), false, tables) : null
    if (found === null) return 'signed-out'
    const { accountId, discordId } = found.account
    if (!(await isFresh(request, accountId))) return 'stale'
    // An account born with Discord has one already; a pending stand-in is not one.
    if (column === 'linked_discord_id' && discordId !== null && !discordId.startsWith('pending:'))
      return discordId === id ? 'already' : 'has-other'
    try {
      const outcome = await attachSignIn(
        config.sql,
        column,
        accountId,
        id,
        now(),
        tables,
        // A Discord a new password took off attaches back to its account,
        // never pointed at an account made ahead (whose claim it refuses).
        column === 'linked_discord_id' &&
          config.claimWaiting &&
          (await takenOff('linked_discord_id', id)) !== accountId
          ? username
          : undefined
      )
      // Attached again: no longer a sign-in a new password took off.
      if (outcome === 'attached')
        await config.sql
          .run('delete from sign_in_tokens where id = ?', await takenOffKey(column, id))
          .catch(() => undefined)
      return outcome
    } catch (err) {
      reportError(err, { step: 'attach-sign-in' })
      return 'failed'
    }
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
  ): Promise<{ token: string; accountId: string }> {
    const at = now()
    // Discord attached to an account born by email or Google signs in there, as it is.
    if (config.password || config.google) {
      const linked = await linkedAccountIdOf(config.sql, user.id, tables).catch(err => {
        // Without LINKED_DISCORD_SQL nothing can be attached: Discord sign-in still works.
        reportError(err, { step: 'linked-discord', message: 'Run LINKED_DISCORD_SQL' })
        return missingColumn(err)
      })
      if (linked !== null) {
        if (config.claimWaiting) {
          // Made ahead for this player after Discord was attached elsewhere: a GM's to sort out.
          const ahead = await accountIdOf(config.sql, waitingFor(user.username), undefined, tables)
          if (ahead !== null)
            reportError(new Error('An account waits for a Discord attached to another account'), {
              step: 'linked-discord-waiting',
              waiting: ahead,
              linked
            })
        }
        const token = await openWhileHeld(request, linked, at, async () => {
          return (await linkedAccountIdOf(config.sql, user.id, tables)) === linked
        })
        return { token, accountId: linked }
      }
    }
    const username = config.claimWaiting ? user.username : undefined
    const known = await accountIdOf(config.sql, user.id, username, tables)
    // Before any account takes it as born, an account made ahead included.
    if (
      (config.password || config.google) &&
      (known === null || (await accountIdOf(config.sql, user.id, undefined, tables)) === null)
    )
      await refuseTakenOff('linked_discord_id', user.id)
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
    if (known === null && (config.password || config.google)) {
      // Attached to another account while this one was being made: that one wins.
      const linked = await linkedAccountIdOf(config.sql, user.id, tables).catch(missingColumn)
      if (linked !== null && linked !== accountId) {
        await forgetAccount(config.sql, accountId, tables)
        const token = await openWhileHeld(request, linked, at, async () => {
          return (await linkedAccountIdOf(config.sql, user.id, tables)) === linked
        })
        return { token, accountId: linked }
      }
    }
    return { token: await openFresh(request, accountId, at), accountId }
  }

  /**
   * A session opened through a sign-in that may be detached meanwhile: opened,
   * then the sign-in checked again, and closed (an error) if it came off.
   */
  async function openWhileHeld(
    request: Request,
    accountId: string,
    at: number,
    held: () => Promise<boolean>
  ): Promise<string> {
    const token = await openSession(config.sql, accountId, at, tables)
    if (!(await held())) {
      await closeSession(config.sql, token, tables)
      throw new NoLongerHeld('The sign-in was detached while signing in')
    }
    const earlier = readCookie(request, sessionCookie)
    if (earlier)
      await closeSession(config.sql, earlier, tables).catch(err =>
        reportError(err, { step: 'close-earlier-session' })
      )
    return token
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
      return redirect(to, [clear, ...(saved?.link ? [linked(url, 'failed')] : failed(url, true))])
    try {
      const tokens = await discord.validateAuthorizationCode(code, saved.verifier)
      const res = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { authorization: `Bearer ${tokens.accessToken()}` }
      })
      if (!res.ok) throw new Error(`Discord /users/@me answered ${res.status}`)
      const user = (await res.json()) as DiscordUser
      if (saved.link)
        return redirect(to, [
          clear,
          linked(url, await attachTo(request, 'linked_discord_id', user.id, user.username))
        ])
      const { token, accountId } = await signInAs(
        request,
        user,
        !(config.scopes ?? ['identify', 'email']).includes('email')
      )
      return redirect(to, [
        clear,
        setCookie(url, sessionCookie, token, SESSION_MS / 1000),
        ...(await freshSet(url, accountId)),
        ...failed(url, false)
      ])
    } catch (err) {
      // Discord's refusal is named (`invalid_client` is a wrong secret), not just its stack.
      const reason =
        err instanceof OAuth2RequestError ? `: ${err.code} ${err.description ?? ''}`.trimEnd() : ''
      if (err instanceof TakenOff)
        return redirect(takenOffPage(to), [clear, linked(url, 'taken-off')])
      reportError(err, { step: 'discord-sign-in', message: `Discord sign-in failed${reason}` })
      return redirect(to, [clear, ...(saved.link ? [linked(url, 'failed')] : failed(url, true))])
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
      avatarUrl: found.account.avatarUrl,
      ...(found.account.passwordEmail
        ? {
            email: found.account.passwordEmail,
            emailVerified: found.account.emailVerifiedAt != null
          }
        : {}),
      methods: {
        discord: realDiscord(found.account) !== null,
        ...(config.google ? { google: Boolean(found.account.googleId) } : {}),
        ...(config.password ? { password: found.account.hasPassword === true } : {})
      }
    }
    return json(
      answer,
      200,
      found.renewed ? [sessionSet(request, url, raw, SESSION_MS / 1000)] : []
    )
  }

  const closed = (request: Request, url: URL): Response => {
    const headers = new Headers({ 'cache-control': 'no-store' })
    headers.append('set-cookie', sessionSet(request, url, '', 0))
    if (readCookie(request, freshCookie))
      headers.append('set-cookie', setCookie(url, freshCookie, '', 0))
    return new Response(null, { status: 204, headers })
  }

  async function signOut(request: Request, url: URL): Promise<Response> {
    const raw = readCookie(request, sessionCookie)
    if (raw) await closeSession(config.sql, raw, tables)
    // A recent sign-in no longer counts once this browser signs out.
    const fresh = readCookie(request, freshCookie)
    if (fresh)
      await config.sql
        .run("delete from sign_in_tokens where id = ? and kind = 'fresh'", await sha256Hex(fresh))
        .catch(err => reportError(err, { step: 'sign-out-fresh' }))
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
        email: account.email ?? account.passwordEmail ?? account.testEmail ?? null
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
      token = (await signInAs(request, user, true)).token
    } catch (err) {
      if (err instanceof TakenOff)
        return json({ errorMessage: 'Sign in on the site, then attach this Discord again' }, 409)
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
      headers: [
        ['set-cookie', sessionSet(request, url, token, SESSION_MS / 1000)],
        ...(await freshSet(url, accountId)).map(c => ['set-cookie', c] as [string, string])
      ]
    })
  }

  /**
   * The caller, for the rate limits: its address as Cloudflare saw it, or for
   * IPv6 its /64, as one home or phone holds a whole /64 to hop around in.
   */
  const callerOf = (request: Request): string => {
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown'
    if (!ip.includes(':')) return ip
    // An IPv4 address carried in IPv6 (`::ffff:1.2.3.4`) is that IPv4 caller.
    const v4 = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(ip)
    if (v4) return v4[1] ?? ip
    const [head = '', tail = ''] = ip.split('::')
    const left = head === '' ? [] : head.split(':')
    const right = tail === '' ? [] : tail.split(':')
    const groups = ip.includes('::')
      ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
      : left
    return `${groups
      .slice(0, 4)
      .map(g => g.toLowerCase().replace(/^0+(?=.)/, ''))
      .join(':')}::/64`
  }

  /** Counts this attempt under each key; the 429 to answer when any is over its limit. */
  async function limited(
    route: string,
    limit: Limit,
    keys: readonly string[]
  ): Promise<Response | null> {
    const at = now()
    for (const key of keys)
      if (await overLimit(config.sql, `${route}:${key}`, limit, at))
        return new Response(
          JSON.stringify({ errorMessage: 'Too many tries. Wait a while and try again.' }),
          {
            status: 429,
            headers: {
              'content-type': 'application/json',
              'cache-control': 'no-store',
              'retry-after': String(Math.ceil(limit.windowMs / 1000))
            }
          }
        )
    return null
  }

  const bodyOf = async (request: Request): Promise<Record<string, unknown>> => {
    const body = (await request.json().catch(() => null)) as unknown
    return body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  }

  /** A signed-in answer: the new session in its cookie, and where to go next. */
  const signedInAs = async (
    request: Request,
    url: URL,
    accountId: string,
    token: string,
    to: unknown
  ): Promise<Response> =>
    json({ to: sitePath(typeof to === 'string' ? to : null, frontDoor) }, 200, [
      sessionSet(request, url, token, SESSION_MS / 1000),
      ...(await freshSet(url, accountId))
    ])

  /**
   * A sibling's sign-in relayed here (`relay`): the sibling's name, the
   * challenge its pass is bound to, and the sibling's pages its emails link to
   * (`url.origin` is then the sibling's).
   */
  interface Relayed {
    site: string
    challenge: string
    pages: { signIn: string; reset: string }
  }

  /** A pass for the relaying sibling, bound to its challenge: what a relayed sign-in answers. */
  async function passFor(accountId: string, relayed: Relayed): Promise<Response> {
    const code = await issuePass(
      config.sql,
      { accountId, audience: relayed.site, challenge: relayed.challenge },
      now(),
      tables
    )
    return json({ code })
  }

  /** Emails a link of this kind to the address; `false` where no mailer is set or it failed. Errors are reported, never thrown. */
  async function sendLink(
    url: URL,
    kind: LinkKind,
    accountId: string,
    email: string,
    relayed?: Relayed
  ): Promise<boolean> {
    const password = config.password
    if (!password?.mail) return false
    const page = relayed
      ? kind === 'reset'
        ? relayed.pages.reset
        : relayed.pages.signIn
      : kind === 'reset'
        ? (password.pages?.reset ?? '/reset-password/')
        : (password.pages?.verify ?? '/verify-email/')
    try {
      const token = await openLink(config.sql, accountId, kind, now())
      const link = `${url.origin}${sitePath(page, '/')}?token=${token}`
      await password.mail(linkMail(kind, email, password.site, link))
      return true
    } catch (err) {
      reportError(err, { step: `password-${kind}-mail` })
      return false
    }
  }

  /**
   * `POST sign-up {email, password, name?, to?}`: a new account that signs in by
   * email, signed in at once, and a confirm link sent. An address already
   * taken is a 409, so the page can offer to sign in or reset instead: this
   * route alone says an address has an account, a trade made for a clear
   * sign-up, and it is held to a few tries an hour per caller.
   */
  async function signUp(request: Request, url: URL, relayed?: Relayed): Promise<Response> {
    const body = await bodyOf(request)
    const email = normalEmail(body.email)
    if (email === null) return json({ errorMessage: 'Enter a valid email address' }, 400)
    const problem = passwordProblem(body.password)
    if (problem !== null) return json({ errorMessage: problem }, 400)
    // Signing up would close this browser's session for a new, empty account.
    const current = readCookie(request, sessionCookie)
    if (current && (await readSession(config.sql, current, now(), false, tables)) !== null)
      return json({ errorMessage: 'You’re already signed in. Sign out first.' }, 409)
    const over = await limited('sign-up', LIMITS.signUp, [callerOf(request)])
    if (over !== null) return over
    if ((await passwordAccount(config.sql, tables.accounts, email)) !== null)
      return json({ errorMessage: 'An account already uses this email' }, 409)
    // Never part of the address: the name is shown to everyone at the table.
    const name =
      typeof body.name === 'string' && body.name.trim() !== ''
        ? body.name.trim().slice(0, 64)
        : 'Player'
    const accountId = crypto.randomUUID()
    const at = now()
    try {
      await savePasswordAccount(
        config.sql,
        tables.accounts,
        { accountId, email, hash: await hashPassword(body.password as string), name },
        at
      )
    } catch (error) {
      // Two sign-ups for one address at once: the other made it.
      if ((await passwordAccount(config.sql, tables.accounts, email)) !== null)
        return json({ errorMessage: 'An account already uses this email' }, 409)
      throw error
    }
    // Counted with resends, so signing up again and again cannot flood the address.
    if (!(await overLimit(config.sql, `verify-address:${email}`, LIMITS.forgotAddress, at)))
      await sendLink(url, 'verify', accountId, email, relayed)
    // Relayed, it signs in nowhere until its address is confirmed (`passable`).
    if (relayed)
      return json(
        { message: 'Check your email: open the link there to confirm your address and sign in.' },
        202
      )
    return signedInAs(request, url, accountId, await openFresh(request, accountId, at), body.to)
  }

  /**
   * `POST password/sign-in {email, password, to?}`. A wrong address and a wrong
   * password answer alike, in the same time, so neither says which accounts exist.
   */
  async function passwordSignIn(request: Request, url: URL, relayed?: Relayed): Promise<Response> {
    const body = await bodyOf(request)
    const email = normalEmail(body.email)
    const password = typeof body.password === 'string' ? body.password : ''
    // A whole table can share one network address, so it gets more tries than one account does.
    const over =
      (await limited('sign-in-caller', LIMITS.signInCaller, [callerOf(request)])) ??
      (email === null
        ? null
        : await limited('sign-in', LIMITS.signIn, [`${callerOf(request)} ${email}`]))
    if (over !== null) return over
    const found = email === null ? null : await passwordAccount(config.sql, tables.accounts, email)
    const ok = await checkPassword(password.slice(0, 1024), found?.hash ?? null)
    if (!ok || found === null)
      return json({ errorMessage: 'That email and password don’t match an account' }, 401)
    if (relayed) return relayedSignIn(found, body.confirm, relayed)
    // A new password set while this was being checked leaves no session.
    const token = await openWhileHeld(request, found.accountId, now(), async () => {
      return (await storedHash(config.sql, tables.accounts, found.accountId)) === found.hash
    }).catch(err => {
      if (err instanceof NoLongerHeld) return null
      throw err
    })
    if (token === null)
      return json({ errorMessage: 'That email and password don’t match an account' }, 401)
    return signedInAs(request, url, found.accountId, token, body.to)
  }

  /**
   * A relayed sign-in whose password matched: a pass for the sibling, once the
   * address is confirmed. An emailed confirm link's token (`confirm`) for this
   * account confirms it now: whoever holds the link and the password owns it.
   */
  async function relayedSignIn(
    found: { accountId: string; hash: string | null },
    confirm: unknown,
    relayed: Relayed
  ): Promise<Response> {
    const account = await accountById(config.sql, found.accountId, tables)
    if (account === null)
      return json({ errorMessage: 'That email and password don’t match an account' }, 401)
    if (!passable(account)) {
      const at = now()
      if (
        !account.passwordEmail ||
        typeof account.emailVerifiedAt === 'number' ||
        (await useLink(config.sql, confirm, 'verify', at, found.accountId)) === null
      )
        return json(
          {
            errorMessage:
              'Confirm your email first: open the link we sent you. Lost it? Reset your password, which confirms it too.'
          },
          403
        )
      await markVerified(config.sql, tables.accounts, found.accountId, at)
    } else if (typeof confirm === 'string') {
      // Confirmed already (by a reset, say): the link is spent all the same.
      await useLink(config.sql, confirm, 'verify', now(), found.accountId)
    }
    const code = await issuePass(
      config.sql,
      { accountId: found.accountId, audience: relayed.site, challenge: relayed.challenge },
      now(),
      tables
    )
    // A new password set while this was being checked: this pass is spent.
    if ((await storedHash(config.sql, tables.accounts, found.accountId)) !== found.hash) {
      await config.sql.run(`delete from ${tables.passes} where id = ?`, await sha256Hex(code))
      return json({ errorMessage: 'That email and password don’t match an account' }, 401)
    }
    return json({ code })
  }

  /**
   * `POST password/forgot {email}`: a reset link to the address when an account
   * uses it. Answers 204 either way, so it says nothing of which accounts exist.
   */
  async function forgotPassword(
    request: Request,
    url: URL,
    ctx?: WaitUntil,
    relayed?: Relayed
  ): Promise<Response> {
    if (!config.password?.mail)
      return json({ errorMessage: 'Password reset isn’t set up on this site yet' }, 503)
    if (!ctx) {
      // Mailing before answering would time out which addresses have accounts.
      reportError(new Error('Forgot-password needs handle(request, ctx)'), {
        step: 'password-forgot'
      })
      return json({ errorMessage: 'Password reset isn’t working right now' }, 500)
    }
    const email = normalEmail((await bodyOf(request)).email)
    if (email === null) return json({ errorMessage: 'Enter a valid email address' }, 400)
    const over =
      (await limited('forgot-caller', LIMITS.forgotCaller, [callerOf(request)])) ??
      (await limited('forgot', LIMITS.forgot, [`${callerOf(request)} ${email}`]))
    if (over !== null) return over
    const at = now()
    ctx.waitUntil(
      (async () => {
        // Past the address's own limit the mail stops, but the answer is the same.
        if (await overLimit(config.sql, `forgot-address:${email}`, LIMITS.forgotAddress, at)) return
        const found = await passwordAccount(config.sql, tables.accounts, email)
        if (found !== null) await sendLink(url, 'reset', found.accountId, email, relayed)
      })().catch(err => reportError(err, { step: 'password-forgot' }))
    )
    return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
  }

  /**
   * `POST password/reset {token, password, to?}`: the new password set, every
   * session of the account closed and any attached Google or Discord taken off
   * (whoever else was in stays out), and this browser signed in. Opening the emailed link also confirms the address.
   */
  async function resetPassword(request: Request, url: URL, relayed?: Relayed): Promise<Response> {
    const body = await bodyOf(request)
    const problem = passwordProblem(body.password)
    if (problem !== null) return json({ errorMessage: problem }, 400)
    const over = await limited('reset', LIMITS.link, [callerOf(request)])
    if (over !== null) return over
    const at = now()
    // Hashed before the link is spent, so a failure here leaves the link working.
    const hash = await hashPassword(body.password as string)
    const accountId = await useLink(config.sql, body.token, 'reset', at)
    if (accountId === null)
      return json({ errorMessage: 'This reset link has expired or was already used' }, 410)
    await shutOut(accountId)
    await setPassword(config.sql, tables.accounts, accountId, hash, at)
    // A sign-in that checked the old password meanwhile is out too, and any
    // pass one gave a sibling meanwhile is spent.
    await config.sql.run(`delete from ${tables.sessions} where account_id = ?`, accountId)
    await dropPasses(accountId)
    await markVerified(config.sql, tables.accounts, accountId, at)
    if (relayed) return passFor(accountId, relayed)
    return signedInAs(request, url, accountId, await openFresh(request, accountId, at), body.to)
  }

  /**
   * Everyone who was in, out, before a new password. Sessions close first, so
   * a later failure leaves no one in; then attached Google and Discord come off
   * (whoever attached them may be who is shut out; a sign-in through one that
   * lands in between is closed by its own re-check), and for {@link TAKEN_OFF_MS}
   * signing in with one makes no new account but asks to attach it again.
   * Then reset links, recent sign-ins and hand-off passes are spent, and the
   * sessions closed once more. A tie to a sibling stays: only a Discord the
   * account was born with ever makes one (`tiedAccount`).
   */
  async function shutOut(accountId: string): Promise<void> {
    await config.sql.run(`delete from ${tables.sessions} where account_id = ?`, accountId)
    const at = now()
    for (const column of ['google_id', 'linked_discord_id'] as const) {
      if (column === 'google_id' && !config.google) continue
      const row = await config.sql
        .first<Record<string, string | null>>(
          `select ${column} as id from ${tables.accounts} where account_id = ?`,
          accountId
        )
        .catch(missingColumn)
      // Only what was attached: an account born with Google keeps it.
      const born = column === 'google_id' ? ' and password_email is not null' : ''
      if (!row?.id) continue
      // The record first: should the clearing fail, nothing was taken off unrecorded.
      const key = await takenOffKey(column, row.id)
      await config.sql.run('delete from sign_in_tokens where id = ?', key)
      await config.sql.run(
        "insert into sign_in_tokens (id, account_id, kind, expires_at) values (?, ?, 'taken-off', ?)",
        key,
        accountId,
        at + TAKEN_OFF_MS
      )
      const done = await config.sql.first<{ account_id: string }>(
        `update ${tables.accounts} set ${column} = null where account_id = ?${born} returning account_id`,
        accountId
      )
      if (done === null) await config.sql.run('delete from sign_in_tokens where id = ?', key)
    }
    await config.sql.run(
      "delete from sign_in_tokens where account_id = ? and kind in ('reset', 'fresh')",
      accountId
    )
    await dropPasses(accountId)
    // Again: a sign-in through one of those that landed meanwhile is out too.
    await config.sql.run(`delete from ${tables.sessions} where account_id = ?`, accountId)
  }

  /** Throws when `err` is not a table the site never made (no `sign_in_tokens`: nothing taken off). */
  function missingTable(err: unknown): null {
    if (!/no such table/i.test(String(err))) throw err
    return null
  }

  /** Throws when `err` is not a column the site never added. */
  function missingColumn(err: unknown): null {
    if (!/no such column/i.test(String(err))) throw err
    return null
  }

  const takenOffKey = (column: LinkColumn, id: string): Promise<string> =>
    sha256Hex(`taken-off:${column}:${id}`)

  /** The account a new password lately took this sign-in off, or `null`. */
  async function takenOff(column: LinkColumn, id: string): Promise<string | null> {
    const row = await config.sql
      .first<{ account_id: string }>(
        "select account_id from sign_in_tokens where id = ? and kind = 'taken-off' and expires_at > ?",
        await takenOffKey(column, id),
        now()
      )
      .catch(missingTable)
    return row?.account_id ?? null
  }

  /** Where a sign-in a new password took off goes: the site's sign-in page, keeping `to`. */
  function takenOffPage(to: string): string {
    const page = config.password?.pages?.signIn
    if (page === undefined) return to
    return `${sitePath(page, frontDoor)}?${new URLSearchParams({ to })}`
  }

  /** Throws {@link TakenOff} when a new password took this sign-in off its account lately. */
  async function refuseTakenOff(column: LinkColumn, id: string): Promise<void> {
    if ((await takenOff(column, id)) !== null) throw new TakenOff()
  }

  /**
   * `POST email/verify {token}`, signed in to the account the link names: the
   * address confirmed. Signed in, because anyone can sign up with an address:
   * the owner opening the link must not vouch for a stranger's account. Signed
   * out is a 401 (sign in, then open it again); a link for another account, or
   * spent or expired, is a 410.
   */
  async function verifyEmail(request: Request): Promise<Response> {
    const raw = readCookie(request, sessionCookie)
    const found = raw ? await readSession(config.sql, raw, now(), false, tables) : null
    if (found === null)
      return json({ errorMessage: 'Sign in to the account to confirm its email' }, 401)
    const over = await limited('verify', LIMITS.link, [callerOf(request)])
    if (over !== null) return over
    const at = now()
    const { accountId } = found.account
    const token = (await bodyOf(request)).token
    if ((await useLink(config.sql, token, 'verify', at, accountId)) === null)
      return json({ errorMessage: 'This link has expired or was already used' }, 410)
    await markVerified(config.sql, tables.accounts, accountId, at)
    return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
  }

  /**
   * `POST password/change {current, password}`, signed in: the current password
   * checked, the new one set, attached Google and Discord taken off, and every
   * session closed (this browser gets a new one).
   * `POST {resend: true}` instead sends the confirm link again.
   */
  async function changePassword(request: Request, url: URL): Promise<Response> {
    const raw = readCookie(request, sessionCookie)
    const found = raw ? await readSession(config.sql, raw, now(), false, tables) : null
    if (raw === null || found === null) return json({ errorMessage: 'Not signed in' }, 401)
    const accountId = found.account.accountId
    const body = await bodyOf(request)
    const over = await limited('change', LIMITS.signIn, [callerOf(request), accountId])
    if (over !== null) return over
    if (body.resend === true) {
      const email = found.account.passwordEmail
      if (!email) return json({ errorMessage: 'This account has no email to confirm' }, 409)
      if (found.account.emailVerifiedAt != null)
        return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
      // As many confirm mails to one address as forgot sends it resets, no more.
      if (await overLimit(config.sql, `verify-address:${email}`, LIMITS.forgotAddress, now()))
        return json({ errorMessage: 'Too many tries. Wait a while and try again.' }, 429)
      return (await sendLink(url, 'verify', accountId, email))
        ? new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
        : json({ errorMessage: 'Email isn’t set up on this site yet' }, 503)
    }
    const stored = await storedHash(config.sql, tables.accounts, accountId)
    if (stored === null) return json({ errorMessage: 'This account has no password' }, 409)
    const current = typeof body.current === 'string' ? body.current.slice(0, 1024) : ''
    if (!(await checkPassword(current, stored)))
      return json({ errorMessage: 'Your current password is wrong' }, 403)
    const problem = passwordProblem(body.password)
    if (problem !== null) return json({ errorMessage: problem }, 400)
    const at = now()
    const hash = await hashPassword(body.password as string)
    // Every session closes, this one too (a copy of its cookie may be why the
    // password changes); this browser gets a new one.
    await shutOut(accountId)
    await setPassword(config.sql, tables.accounts, accountId, hash, at)
    // A sign-in that checked the old password meanwhile is out too.
    await config.sql.run(`delete from ${tables.sessions} where account_id = ?`, accountId)
    const token = await openSession(config.sql, accountId, at, tables)
    const headers = new Headers({ 'cache-control': 'no-store' })
    headers.append('set-cookie', sessionSet(request, url, token, SESSION_MS / 1000))
    // The current password was just given: as recent a sign-in as any.
    for (const cookie of await freshSet(url, accountId)) headers.append('set-cookie', cookie)
    return new Response(null, { status: 204, headers })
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
    // With its own sign-in page, this site signs them in itself when they are not there.
    const asked = signInAsk(url.searchParams.get('sign-in'))
    const ask: SignInAsk | null =
      asked === '1' && config.handOff.ownSignIn !== undefined ? 'here' : asked
    const signIn = ask !== null
    if (ask !== null) sibling.searchParams.set('sign-in', ask)
    const saved: HandOffCookie = {
      state,
      verifier,
      from,
      to,
      ...(signIn ? { signIn } : {}),
      ...(ask !== null && ask !== '1' ? { ask } : {})
    }
    return redirect(sibling.href, [
      setCookie(url, handOffCookie(state), base64urlJson(saved), HAND_OFF_TTL_S, {
        path: handOffPath
      })
    ])
  }

  /**
   * The account's passes not yet redeemed, gone: a new password means no one
   * who was in carries the account on to a sibling. Sessions a sibling already
   * opened are the sibling's, and last until they end there.
   */
  async function dropPasses(accountId: string): Promise<void> {
    if (!config.handOff) return
    await config.sql.run(`delete from ${tables.passes} where account_id = ?`, accountId)
  }

  /**
   * Step 2, on the site the visitor is signed in to: `?for=<sibling>&state&challenge`.
   * A pass for a Discord account, or an email account whose address is
   * confirmed, goes back to the sibling; anyone else goes back with `none`
   * (an unconfirmed address is anyone's to type). A sibling this site does not
   * list gets nothing.
   */
  /** Whether an account may be carried on to a sibling: not one waiting, nor an unconfirmed address. */
  const passable = (a: Account): boolean => {
    if (a.discordId !== null) return !isWaiting(a.discordId)
    if (a.passwordEmail) return typeof a.emailVerifiedAt === 'number'
    return true
  }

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
    const ask = signInAsk(query.get('sign-in'))
    if (ask !== null) back.searchParams.set('sign-in', ask)
    const found = await signedInHere(request)
    if (found !== null && passable(found.account)) {
      const code = await issuePass(
        config.sql,
        { accountId: found.account.accountId, audience, challenge },
        now(),
        tables
      )
      // Signed out meanwhile (a new password closes sessions, then spends passes): no pass.
      if ((await signedInHere(request)) === null) {
        await config.sql.run(`delete from ${tables.passes} where id = ?`, await sha256Hex(code))
        back.searchParams.set('none', '1')
        return redirect(back.href)
      }
      back.searchParams.set('code', code)
    } else {
      const page = config.handOff?.signInPage
      if (found === null && page !== undefined && ask === '1') {
        const resume = `${url.pathname}${url.search}`
        return redirect(
          `${sitePath(page, frontDoor)}?${new URLSearchParams({ site: audience, to: resume })}`
        )
      }
      // The sibling's "Continue with Discord" or "with Google": straight to it
      // and back here, once (`tried`), so a sign-in that fails cannot loop.
      if (found === null && (ask === 'discord' || ask === 'google') && !query.has('tried')) {
        const provider =
          config.handOff?.providers?.[ask] ??
          (ask === 'discord'
            ? discordClient(url)
              ? paths.signIn
              : undefined
            : config.google
              ? paths.googleSignIn
              : undefined)
        if (provider !== undefined) {
          const resume = new URL(url.href)
          resume.searchParams.set('tried', '1')
          return redirect(
            `${sitePath(provider, frontDoor)}?${new URLSearchParams({ to: `${resume.pathname}${resume.search}` })}`
          )
        }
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
          ...(value.signIn === true ? { signIn: true } : {}),
          ...(signInAsk(typeof value.ask === 'string' ? value.ask : null) !== null
            ? { ask: value.ask as SignInAsk }
            : {})
        }
      : null
  }

  /** Who a pass from the sibling names: redeemed from this Worker, with the verifier its challenge holds. Throws on any failure. */
  async function profileFor(
    sibling: URL,
    from: string,
    code: string,
    verifier: string
  ): Promise<HandOffProfile> {
    const res = await fetch(sibling.href, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ code, verifier, for: config.handOff?.self ?? '' }),
      redirect: 'manual',
      signal: AbortSignal.timeout(SIBLING_TIMEOUT_MS)
    })
    if (!res.ok) throw new Error(`${from}'s hand-off answered ${res.status}`)
    const body = (await res.json()) as Partial<HandOffProfile> | null
    if (typeof body?.account !== 'string' || !ACCOUNT.test(body.account))
      throw new Error(`${from}'s hand-off named no account`)
    const discordId = typeof body.discordId === 'string' ? body.discordId : null
    if (discordId !== null && !SNOWFLAKE.test(discordId))
      throw new Error(`${from}'s hand-off named a Discord id that is not one`)
    const attached = typeof body.attachedDiscord === 'string' ? body.attachedDiscord : null
    return {
      account: body.account,
      discordId,
      attachedDiscord: attached !== null && SNOWFLAKE.test(attached) ? attached : null,
      name: typeof body.name === 'string' && body.name.length <= NAME_MAX ? body.name : null,
      avatarUrl: httpsUrl(body.avatarUrl)
    }
  }

  /**
   * `POST <paths.relay><route>/` on a site that takes hand-offs: its own sign-in
   * page's email routes, relayed to the trusted site (`HandOffConfig.relay`).
   * A pass comes back for a sign-in or a reset, redeemed here as a hand-off's
   * is, and the visitor is signed in here; anything else is passed on as it came.
   */
  async function relayHere(request: Request, url: URL, route: RelayRoute): Promise<Response> {
    const handOff = config.handOff
    const from = handOff?.trusts
    const sibling = siblingAt(handOff, from ?? null, url)
    if (handOff?.relay === undefined || from === undefined || sibling === null)
      return new Response('Not Found', { status: 404 })
    const body = await bodyOf(request)
    const verifier = generateCodeVerifier()
    const forwarded: Record<string, unknown> = { challenge: await sha256Hex(verifier) }
    for (const key of ['email', 'password', 'name', 'token', 'confirm'])
      if (typeof body[key] === 'string') forwarded[key] = body[key]
    let res: Response
    try {
      res = await handOff.relay.fetch(
        new Request(`https://${from}.relay${AUTH_PATHS.relay ?? '/auth/relay/'}${route}/`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            [RELAY_CALLER_HEADER]: request.headers.get('cf-connecting-ip') ?? 'unknown'
          },
          body: JSON.stringify(forwarded)
        })
      )
    } catch (err) {
      reportError(err, { step: 'relay', message: `Sign-in relay to ${from} failed` })
      return json({ errorMessage: 'Sign-in isn’t working right now. Try again soon.' }, 502)
    }
    if (!(route === 'sign-in' || route === 'reset') || !res.ok) {
      const headers: Record<string, string> = { 'cache-control': 'no-store' }
      for (const name of ['content-type', 'retry-after']) {
        const value = res.headers.get(name)
        if (value !== null) headers[name] = value
      }
      return new Response(res.status === 204 ? null : await res.text(), {
        status: res.status,
        headers
      })
    }
    try {
      const answer = (await res.json()) as { code?: unknown } | null
      const code = answer?.code
      if (typeof code !== 'string' || !TOKEN.test(code))
        throw new Error(`${from}'s relay gave no pass`)
      const profile = await profileFor(sibling, from, code, verifier)
      const at = now()
      const accountId = await tiedAccount(`${from}:${profile.account}`, profile, at)
      // An account made ahead here waits for its owner's Discord username.
      if (accountId === 'discord' && discordClient(url) === null)
        return json({ errorMessage: 'This account signs in here with Discord.' }, 409)
      if (accountId === 'discord')
        return json({
          to: `${paths.signIn}?${new URLSearchParams({ to: sitePath(typeof body.to === 'string' ? body.to : null, frontDoor) })}`
        })
      return signedInAs(request, url, accountId, await openFresh(request, accountId, at), body.to)
    } catch (err) {
      reportError(err, { step: 'relay', message: 'Relayed sign-in could not be finished' })
      return json({ errorMessage: 'Sign-in isn’t working right now. Try again soon.' }, 502)
    }
  }

  /** {@link Auth.relay}: a sibling's sign-in, relayed here by its Worker. */
  async function relayFor(
    request: Request,
    ask: { site: string; ctx?: WaitUntil | undefined }
  ): Promise<Response> {
    const url = new URL(request.url)
    const route = relayRouteOf(url.pathname)
    const home = siblingAt(config.handOff, ask.site, url)
    if (request.method !== 'POST')
      return new Response('Method Not Allowed', { status: 405, headers: { allow: 'POST' } })
    if (route === null || home === null || !config.password || config.handOff?.trusts !== undefined)
      return json({ errorMessage: 'Not a sign-in this site relays' }, 404)
    const body = await bodyOf(request)
    const challenge = typeof body.challenge === 'string' ? body.challenge : ''
    if ((route === 'sign-in' || route === 'reset') && !TOKEN.test(challenge))
      return json({ errorMessage: 'challenge' }, 400)
    const relayed: Relayed = {
      site: ask.site,
      challenge,
      pages: {
        signIn: config.handOff?.relayPages?.signIn ?? '/sign-in/',
        reset: config.handOff?.relayPages?.reset ?? '/reset-password/'
      }
    }
    // As the visitor's own request, from the sibling's address: its emails
    // link to the sibling's pages, its limits count the visitor's address.
    const there = new URL(sitePath(url.pathname, '/'), home.origin)
    const caller = request.headers.get(RELAY_CALLER_HEADER) ?? 'unknown'
    const own = new Request(there, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': caller.slice(0, 64) },
      body: JSON.stringify(body)
    })
    switch (route) {
      case 'sign-in':
        return passwordSignIn(own, there, relayed)
      case 'sign-up':
        return signUp(own, there, relayed)
      case 'forgot':
        return forgotPassword(own, there, ask.ctx, relayed)
      case 'reset':
        return resetPassword(own, there, relayed)
    }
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
    const echoed = signInAsk(url.searchParams.get('sign-in'))
    const button = saved?.signIn === true || echoed !== null
    const ask = saved?.ask ?? echoed
    const own = config.handOff?.ownSignIn
    const backSignedOut = (): Response => {
      // Signed out there too: sign in here, on this site's own page. Only a
      // provider's round trip that came back without a sign-in is a failure.
      if (own !== undefined && ask !== null && ask !== '1')
        return redirect(`${sitePath(own, frontDoor)}?${new URLSearchParams({ to })}`, [
          clear,
          ...(ask === 'here' ? [] : failed(url, true))
        ])
      return redirect(to, [clear, ...(button ? failed(url, true) : [])])
    }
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
      profile = await profileFor(sibling, saved.from, code, saved.verifier)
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
   * Discord id is never added to an account that has none, and a tie that
   * names one (`account:<the central site's id>`) never moves, so its name to
   * the rooms never changes under it.
   * `discord` where a first visit must sign in with Discord (`claimWaiting`).
   */
  /**
   * Whether a Discord id belongs, here, to an account born without it: attached
   * to one, or lately taken off one by a new password (its sign-in says so).
   */
  async function signsInHereByDiscord(discordId: string): Promise<boolean> {
    if (!config.password && !config.google) return false
    return (
      (await attachedHere(discordId)) || (await takenOff('linked_discord_id', discordId)) !== null
    )
  }

  /** Whether a Discord id is attached here to an account born without it. */
  async function attachedHere(discordId: string): Promise<boolean> {
    if (!config.password && !config.google) return false
    // Only a site without LINKED_DISCORD_SQL reads as none; any other failure throws.
    return (await linkedAccountIdOf(config.sql, discordId, tables).catch(missingColumn)) !== null
  }

  /**
   * Whether the account is named to the rooms by its tie (`account:<the
   * central site's id>`): no Discord, not a test account. Such a tie never
   * moves, so nothing it saved loses its owner.
   */
  async function namedByTie(accountId: string): Promise<boolean> {
    if (!config.handOff?.centralNames) return false
    const held = await accountById(config.sql, accountId, tables)
    return held !== null && held.discordId === null && !held.testEmail
  }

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
    if (tied !== null && (byDiscord === null || byDiscord === tied || (await namedByTie(tied)))) {
      // Kept for what it saved, though the Discord now signs in to another account here: reported, to merge by hand.
      if (byDiscord !== null && byDiscord !== tied)
        reportError(
          new Error(`Hand-off: ${centralId} kept on ${tied}, its Discord on ${byDiscord}`),
          {
            step: 'hand-off'
          }
        )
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
    // Attached here to an account born without it: that account is the
    // player's, but an attached Discord never ties (a new password takes it
    // off, and a tie would outlast it), so they sign in with it here instead.
    // Taken off an account here by a new password: Discord sign-in says so.
    if (profile.discordId !== null && (await signsInHereByDiscord(profile.discordId)))
      return 'discord'
    // Attached to the account there: where that Discord is someone here, the
    // player signs in with it, rather than land in a new, empty account.
    const attached = profile.discordId === null ? (profile.attachedDiscord ?? null) : null
    if (
      attached !== null &&
      (config.claimWaiting ||
        (await accountIdOf(config.sql, attached, undefined, tables)) !== null ||
        (await signsInHereByDiscord(attached)))
    )
      return 'discord'
    const accountId = crypto.randomUUID()
    try {
      await saveTiedAccount(config.sql, { accountId, centralId, ...profile }, at, tables)
      // Attached to another account here meanwhile (another tab): that one wins.
      if (profile.discordId !== null && (await attachedHere(profile.discordId))) {
        await forgetAccount(config.sql, accountId, tables)
        return 'discord'
      }
      return accountId
    } catch (error) {
      // A first hand-off racing another (two tabs): the other made the account.
      // The other was forgotten for a Discord attached meanwhile: so is this one.
      if (profile.discordId !== null && (await attachedHere(profile.discordId))) return 'discord'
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
    // Only a Discord the account was born with: an attached one can be taken
    // off here by a new password, and the sibling would keep it.
    const discordId = account.discordId
    const attached = account.linkedDiscordId ?? null
    const answer: HandOffProfile = {
      account: account.accountId,
      discordId: discordId !== null && SNOWFLAKE.test(discordId) ? discordId : null,
      attachedDiscord: attached !== null && SNOWFLAKE.test(attached) ? attached : null,
      name: account.name,
      avatarUrl: account.avatarUrl
    }
    return new Response(JSON.stringify(answer), {
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
    })
  }

  const googleClient = (url: URL): Google | null =>
    config.google
      ? new Google(
          config.google.clientId,
          config.google.clientSecret,
          `${url.origin}${paths.googleCallback ?? AUTH_PATHS.googleCallback}`
        )
      : null

  /** `GET google/sign-in?to=&link=`: to Google, PKCE and state in a cookie. */
  function googleSignIn(url: URL): Response {
    const google = googleClient(url)
    if (google === null) return new Response('Sign-in is not configured here', { status: 503 })
    const state = generateState()
    const verifier = generateCodeVerifier()
    const to = sitePath(url.searchParams.get('to'), frontDoor)
    const link = url.searchParams.get('link') === '1'
    const authorize = google.createAuthorizationURL(state, verifier, ['openid', 'email', 'profile'])
    // Always the chooser: a shared computer must not sign in as whoever used it last.
    authorize.searchParams.set('prompt', 'select_account')
    return redirect(authorize.href, [
      setCookie(
        url,
        googleCookie,
        base64urlJson({ state, verifier, to, ...(link ? { link } : {}) }),
        OAUTH_TTL_S,
        { path: googlePath }
      )
    ])
  }

  /** Google's ID token claims read. */
  interface GoogleClaims {
    iss?: unknown
    aud?: unknown
    azp?: unknown
    sub?: unknown
    email?: unknown
    email_verified?: unknown
    name?: unknown
    picture?: unknown
  }

  /**
   * `GET google/callback`: the code traded for an ID token, straight from
   * Google's token endpoint over TLS (so its claims are Google's, OpenID
   * Connect §3.1.3.7), then the account signed in to (made the first time),
   * or with `link`, attached to the signed-in one. Never joined by email.
   */
  async function googleCallback(request: Request, url: URL): Promise<Response> {
    const raw = readCookie(request, googleCookie)
    const value = raw ? (fromBase64urlJson(raw) as Partial<OAuthCookie> | null) : null
    const clear = setCookie(url, googleCookie, '', 0, { path: googlePath })
    const to = sitePath(typeof value?.to === 'string' ? value.to : null, frontDoor)
    const link = value?.link === true
    const fail = (): Response =>
      redirect(to, [clear, ...(link ? [linked(url, 'failed')] : failed(url, true))])
    const code = url.searchParams.get('code')
    const google = googleClient(url)
    if (
      !code ||
      !google ||
      typeof value?.state !== 'string' ||
      typeof value.verifier !== 'string' ||
      value.state !== url.searchParams.get('state')
    )
      return fail()
    try {
      const tokens = await google.validateAuthorizationCode(code, value.verifier)
      const claims = decodeIdToken(tokens.idToken()) as GoogleClaims
      // Unsigned is allowed over TLS from the token endpoint; a wrong issuer or audience never is.
      if (
        !GOOGLE_ISSUERS.includes(String(claims.iss)) ||
        !audienceIs(claims.aud, claims.azp, config.google?.clientId ?? '')
      )
        throw new Error('Google gave a token for someone else')
      if (typeof claims.sub !== 'string' || claims.sub === '')
        throw new Error('Google gave no subject')
      const googleId = claims.sub
      if (link)
        return redirect(to, [clear, linked(url, await attachTo(request, 'google_id', googleId))])
      const at = now()
      const known = await googleAccountIdOf(config.sql, googleId, tables)
      if (known === null) await refuseTakenOff('google_id', googleId)
      const save = (accountId: string) =>
        saveGoogleAccount(
          config.sql,
          {
            accountId,
            googleId,
            name: typeof claims.name === 'string' && claims.name ? claims.name.slice(0, 64) : null,
            avatarUrl: httpsUrl(claims.picture),
            email:
              claims.email_verified === true && typeof claims.email === 'string'
                ? claims.email.toLowerCase()
                : null
          },
          at,
          tables
        )
      // Attached to an account born another way: its profile is that way's,
      // untouched. Only an account whose picture is Google's (or none) follows it.
      const own = known === null ? null : await accountById(config.sql, known, tables)
      const attached =
        own !== null &&
        (own.discordId !== null ||
          Boolean(own.passwordEmail) ||
          Boolean(own.testEmail) ||
          (own.avatarUrl !== null && !isGooglePicture(own.avatarUrl)))
      let accountId = known ?? crypto.randomUUID()
      try {
        if (!attached) await save(accountId)
      } catch (error) {
        // A first sign-in racing another (two tabs): the other made the account.
        const made = known === null ? await googleAccountIdOf(config.sql, googleId, tables) : null
        if (made === null) throw error
        accountId = made
      }
      const owner = accountId
      const token = await openWhileHeld(request, owner, at, async () => {
        return (await googleAccountIdOf(config.sql, googleId, tables)) === owner
      })
      return redirect(to, [
        clear,
        setCookie(url, sessionCookie, token, SESSION_MS / 1000),
        ...(await freshSet(url, accountId)),
        ...failed(url, false)
      ])
    } catch (err) {
      const reason =
        err instanceof OAuth2RequestError ? `: ${err.code} ${err.description ?? ''}`.trimEnd() : ''
      if (err instanceof TakenOff)
        return redirect(takenOffPage(to), [clear, linked(url, 'taken-off')])
      reportError(err, { step: 'google-sign-in', message: `Google sign-in failed${reason}` })
      return fail()
    }
  }

  /**
   * `POST detach {method: 'discord' | 'google'}`, signed in within the last
   * few minutes: an attached sign-in taken off, unless it is the account's
   * only way in (409). Discord the account was born with never comes off.
   */
  async function detach(request: Request): Promise<Response> {
    const raw = readCookie(request, sessionCookie)
    const found = raw ? await readSession(config.sql, raw, now(), false, tables) : null
    if (found === null) return json({ errorMessage: 'Not signed in' }, 401)
    if (!(await isFresh(request, found.account.accountId)))
      return json({ errorMessage: 'Sign in again to change how you sign in' }, 403)
    const method = (await bodyOf(request)).method
    const column: LinkColumn | null =
      method === 'discord'
        ? 'linked_discord_id'
        : method === 'google' && config.google
          ? 'google_id'
          : null
    if (column === null) return json({ errorMessage: 'Nothing to take off' }, 400)
    const outcome = await detachSignIn(config.sql, column, found.account.accountId, now(), tables, {
      google: config.google !== undefined,
      password: config.password !== undefined
    })
    if (outcome === 'last')
      return json({ errorMessage: 'This is the only way you sign in. Add another first.' }, 409)
    if (outcome === 'none') return json({ errorMessage: 'Nothing to take off' }, 404)
    // Whoever signed in through it is signed out: only this browser stays.
    await config.sql.run(
      `delete from ${tables.sessions} where account_id = ? and id != ?`,
      found.account.accountId,
      await sha256Hex(raw ?? '')
    )
    await dropPasses(found.account.accountId)
    return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
  }

  return {
    async handle(request, ctx) {
      const url = new URL(request.url)
      const get = request.method === 'GET'
      const post = request.method === 'POST'
      const postOnly = (allow = 'POST'): Response =>
        new Response('Method Not Allowed', { status: 405, headers: { allow } })
      // The password routes answer this site's own pages only: through the
      // Activity's frame every player may arrive from Discord's one address,
      // and would share each rate limit. The Activity signs in with Discord.
      const ownPage = (run: () => Promise<Response>): Promise<Response> =>
        sameOrigin(request, url)
          ? run()
          : Promise.resolve(new Response('Forbidden', { status: 403 }))
      const guarded = (run: () => Promise<Response>): Promise<Response> =>
        fromSite(request, url) ? run() : Promise.resolve(new Response('Forbidden', { status: 403 }))
      // HEAD and OPTIONS stay the site's to answer, on every path.
      if (request.method === 'HEAD' || request.method === 'OPTIONS') return null
      const relayDir = paths.relay ?? AUTH_PATHS.relay ?? '/auth/relay/'
      if (config.handOff?.relay !== undefined && withSlash(url.pathname).startsWith(relayDir)) {
        const relayRoute = relayRouteOf(url.pathname)
        if (relayRoute === null || withSlash(url.pathname) !== `${relayDir}${relayRoute}/`)
          return null
        return post ? ownPage(() => relayHere(request, url, relayRoute)) : postOnly()
      }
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
        case 'signUp':
          if (!config.password) return null
          return post ? ownPage(() => signUp(request, url)) : postOnly()
        case 'passwordSignIn':
          if (!config.password) return null
          return post ? ownPage(() => passwordSignIn(request, url)) : postOnly()
        case 'forgotPassword':
          if (!config.password) return null
          return post ? ownPage(() => forgotPassword(request, url, ctx)) : postOnly()
        case 'resetPassword':
          if (!config.password) return null
          return post ? ownPage(() => resetPassword(request, url)) : postOnly()
        case 'verifyEmail':
          if (!config.password) return null
          return post ? ownPage(() => verifyEmail(request)) : postOnly()
        case 'detach':
          if (!config.password && !config.google) return null
          return post ? guarded(() => detach(request)) : postOnly()
        case 'googleSignIn':
          if (!config.google) return null
          return get ? googleSignIn(url) : null
        case 'googleCallback':
          if (!config.google) return null
          return get ? googleCallback(request, url) : null
        case 'changePassword':
          if (!config.password) return null
          return post ? ownPage(() => changePassword(request, url)) : postOnly()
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
    relay: relayFor,
    async identityOf(request) {
      const raw = readCookie(request, sessionCookie)
      if (!raw) return null
      // Never renews: only the session route sets the cookie again.
      const found = await readSession(config.sql, raw, now(), false, tables)
      return found === null ? null : await identityFor(found.account)
    }
  }
}
