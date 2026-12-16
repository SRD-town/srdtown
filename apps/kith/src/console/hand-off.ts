import { AUTH_PATHS, type Auth, createAuth } from '@kithtown/worker/auth'
import { d1Sql } from '@kithtown/worker/d1'
import type { Env } from '../env.ts'
import { SIGN_IN_TABLES } from './session.ts'

/**
 * Sign in with Kith: Kith is the central account, and the game sites (vassal
 * sites) sign their visitors in through it. A site's "Sign in with Kith" (or a
 * link from Kith) runs the kit's hand-off (`@kithtown/worker/auth`, `handOff`):
 * the site asks `HAND_OFF_PATH` here for a one-minute pass for whoever is
 * signed in to Kith, and redeems it from its own Worker. Kith only gives; it
 * trusts no site's sign-in.
 */
export const HAND_OFF_PATH = AUTH_PATHS.handOff ?? '/auth/hand-off/'

/**
 * Where a visitor signed out of Kith signs in when a site's button sent them:
 * given `site` (which site, so the page can say so) and `to` (the hand-off,
 * resumed once signed in).
 */
export const SIGN_IN_PAGE = '/sign-in/'

/** Each vassal site's hand-off address, by the name Kith knows it by (`SITES`). */
export const HAND_OFF_SITES: Readonly<Record<string, string>> = {
  salvageunion: 'https://salvageunion.io/auth/hand-off/',
  'duality-town': 'https://duality.town/auth/hand-off/'
}

/** The kit's sign-in over Kith's tables and cookie, answering the hand-off alone. */
export function handOffAuth(env: Env): Auth {
  return createAuth({
    sql: d1Sql(env.DB),
    tables: SIGN_IN_TABLES,
    // `kith_session`, Kith's own cookie (`SESSION_COOKIE`).
    cookiePrefix: 'kith',
    handOff: { self: 'kith', sites: HAND_OFF_SITES, signInPage: SIGN_IN_PAGE }
  })
}
