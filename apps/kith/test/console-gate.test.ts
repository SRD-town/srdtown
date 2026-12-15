import { signedIn } from './sign-in.ts'
import { resetSettings } from './reset-settings.ts'
import { env } from 'cloudflare:test'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, schema } from '../src/db/index.ts'
import { SETTING_KEYS, setSetting, clearSetting } from '../src/db/settings.ts'
import { createApp } from '../src/http/app.ts'
import { SESSION_COOKIE } from '../src/console/cookies.ts'
import {
  SIGN_IN_TABLES,
  blankDiscordTokens,
  endSession,
  sessionFrom
} from '../src/console/session.ts'
import { issueLoginToken, issueSession } from '../src/console/cookies.ts'
import { FIRST_CIRCLE_ID } from '../src/circles/index.ts'
import { forgetOrganisers } from '../src/hub/organiser-seen.ts'

const RUNNERS_ONLY = `/api/v1/circles/${FIRST_CIRCLE_ID}/settings`

/**
 * Who may run a circle, read the way the dashboard reads it, and the session
 * behind sign-in. The important claim is that a permission is read from
 * Discord with the bot token — so nothing a person holds is ever consulted
 * about what they may do. A circle's settings are only its runners', so they
 * stand in for every page that is.
 */
const app = createApp()
const realFetch = globalThis.fetch
const NOW = new Date('2026-09-14T12:00:00Z')

const ORGANISER_ROLE = 'role-organiser'

let calls: { url: string; auth: string | null; body?: Record<string, string> }[] = []
let memberResponse: () => Response
let tokenResponse: () => Response

function consoleEnv() {
  return {
    ...env,
    CONSOLE_SESSION_SECRET: 'a-secret',
    DISCORD_APPLICATION_ID: 'app-1',
    DISCORD_CLIENT_SECRET: 'shh',
    DISCORD_BOT_TOKEN: 'bot-token'
  }
}

/**
 * Minted against the real clock, never the fixed `NOW` above.
 *
 * The gate checks a cookie's expiry against the clock it is actually running
 * on, so a cookie minted at a date written into this file is valid for the seven
 * days after it and then fails for ever, on a change to nothing. The tests below
 * that pass `NOW` to `sessionFrom` are unaffected: a cookie minted now is
 * unexpired at any date those tests name.
 */
async function cookieFor(userId: string): Promise<string> {
  return `${SESSION_COOKIE}=${await signedIn(consoleEnv(), userId, new Date())}`
}

function api(path: string, cookie?: string) {
  return app.fetch(
    new Request(`https://kith.test${path}`, cookie ? { headers: { cookie } } : {}),
    consoleEnv()
  )
}

async function seedUser(id: string) {
  await db(env)
    .insert(schema.users)
    .values({ discordId: id, username: `u-${id}`, feedToken: `t-${id}` })
    .onConflictDoNothing()
}

beforeEach(async () => {
  calls = []
  forgetOrganisers()
  memberResponse = () => Response.json({ roles: [ORGANISER_ROLE], user: { id: '1001' } })
  tokenResponse = () =>
    Response.json({ access_token: 'at-new', refresh_token: 'rt-new', expires_in: 604_800 })

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const headers = new Headers(init?.headers)
    calls.push({ url, auth: headers.get('authorization') })

    if (url.includes('/oauth2/token')) {
      calls[calls.length - 1]!.body = Object.fromEntries(
        new URLSearchParams(String(init?.body ?? ''))
      )
      return tokenResponse()
    }
    if (url.includes('/members/')) return memberResponse()
    return new Response('unexpected', { status: 500 })
  }) as typeof fetch

  await env.DB.prepare('DELETE FROM discord_tokens').run()
  await env.DB.prepare('DELETE FROM retired_session_cookies').run()
  await env.DB.prepare('DELETE FROM sign_in_sessions').run()
  await env.DB.prepare('DELETE FROM sign_in_accounts').run()
  await env.DB.prepare('DELETE FROM users').run()
  await resetSettings()
  await setSetting(env, SETTING_KEYS.guildId, 'g1', FIRST_CIRCLE_ID)
  await setSetting(env, SETTING_KEYS.organiserRoleId, ORGANISER_ROLE, FIRST_CIRCLE_ID)
})

afterEach(() => {
  globalThis.fetch = realFetch
})

describe('who may run the circle', () => {
  it('turns away somebody with no cookie at all, asking Discord nothing', async () => {
    expect((await api(RUNNERS_ONLY)).status).toBe(401)
    expect(calls).toEqual([])
  })

  it('lets an organiser through, having asked Discord as the bot', async () => {
    await seedUser('1001')

    expect((await api(RUNNERS_ONLY, await cookieFor('1001'))).status).toBe(200)

    const member = calls.find(call => call.url.includes('/members/'))
    expect(member?.url).toContain('/guilds/g1/members/1001')
    // The bot token, never the user's bearer. This is the invariant.
    expect(member?.auth).toBe('Bot bot-token')
    expect(calls.every(call => call.auth !== 'Bearer at-old')).toBe(true)
  })

  it("answers somebody without the role as though the page weren't there", async () => {
    await seedUser('1001')
    memberResponse = () => Response.json({ roles: ['role-someone-else'] })

    expect((await api(RUNNERS_ONLY, await cookieFor('1001'))).status).toBe(404)
  })

  it('treats somebody who has left the server as not an organiser', async () => {
    await seedUser('1001')
    memberResponse = () =>
      Response.json({ message: 'Unknown Member', code: 10007 }, { status: 404 })

    expect((await api(RUNNERS_ONLY, await cookieFor('1001'))).status).toBe(404)
  })

  it('fails closed when the organiser role has not been seeded', async () => {
    await seedUser('1001')
    await clearSetting(env, SETTING_KEYS.organiserRoleId, FIRST_CIRCLE_ID)

    // Nobody being an organiser is wrong in a way somebody notices at once.
    // Everybody being one is wrong in a way nobody notices until it matters.
    expect((await api(RUNNERS_ONLY, await cookieFor('1001'))).status).toBe(404)
  })

  it("lets the circle's owner and a stored organiser through without the role, and asks Discord nothing", async () => {
    await seedUser('1001')
    await seedUser('1002')
    await clearSetting(env, SETTING_KEYS.organiserRoleId, FIRST_CIRCLE_ID)
    await env.DB.prepare("UPDATE circles SET owner_user_id = '1001' WHERE id = ?")
      .bind(FIRST_CIRCLE_ID)
      .run()
    await db(env)
      .insert(schema.circleOrganisers)
      .values({ circleId: FIRST_CIRCLE_ID, userId: '1002' })

    try {
      expect((await api(RUNNERS_ONLY, await cookieFor('1001'))).status).toBe(200)
      expect((await api(RUNNERS_ONLY, await cookieFor('1002'))).status).toBe(200)
      expect(calls.some(call => call.url.includes('/members/'))).toBe(false)
    } finally {
      await env.DB.prepare('UPDATE circles SET owner_user_id = NULL WHERE id = ?')
        .bind(FIRST_CIRCLE_ID)
        .run()
      await env.DB.prepare('DELETE FROM circle_organisers').run()
    }
  })

  it('reads the role again on the next request', async () => {
    await seedUser('1001')
    const cookie = await cookieFor('1001')

    expect((await api(RUNNERS_ONLY, cookie)).status).toBe(200)
    memberResponse = () => Response.json({ roles: [] })

    // Nothing is cached and nothing is in the cookie, so losing the role in
    // Discord is a permission gone now rather than at the next login.
    expect((await api(RUNNERS_ONLY, cookie)).status).toBe(404)
  })
})

describe('the session', () => {
  const count = async (table: string) =>
    (await env.DB.prepare(`SELECT count(*) AS n FROM ${table}`).first<{ n: number }>())?.n

  it('reads a kit session without asking Discord anything', async () => {
    await seedUser('1001')
    expect(await sessionFrom(consoleEnv(), await cookieFor('1001'), new Date())).toEqual({
      userId: '1001'
    })
    expect(calls).toEqual([])
  })

  it('swaps a cookie from before the kit for a kit session, so nobody is signed out', async () => {
    await seedUser('1001')
    // Written a moment after the person's row, as every real one was.
    const later = new Date(Date.now() + 5_000)
    const old = `${SESSION_COOKIE}=${await issueSession(consoleEnv(), '1001', later)}`
    // Begun on Discord's authorize page: it stood on Kith's token pair.
    expect(await sessionFrom(consoleEnv(), old, later)).toBeUndefined()
    await env.DB.prepare(
      "INSERT INTO discord_tokens (user_id, access_token, refresh_token, expires_at) VALUES ('1001', 'a', 'r', 4102444800)"
    ).run()
    expect(await sessionFrom(consoleEnv(), old, later)).toEqual({ userId: '1001' })

    const res = await api('/healthz', old)
    const set = res.headers.get('set-cookie') ?? ''
    const token = /kith_session=([0-9a-f]{64});/.exec(set)?.[1]
    expect(token).toBeDefined()
    expect(set).toContain('HttpOnly')
    expect(await sessionFrom(consoleEnv(), `${SESSION_COOKIE}=${token}`, new Date())).toEqual({
      userId: '1001'
    })
    expect(await count(SIGN_IN_TABLES.sessions)).toBe(1)
    // Kith keeps no Discord token: the clock blanks any pair left.
    await blankDiscordTokens(consoleEnv())
    expect(
      await env.DB.prepare('SELECT access_token, refresh_token FROM discord_tokens').first()
    ).toEqual({ access_token: '', refresh_token: '' })
    expect(await sessionFrom(consoleEnv(), old, later)).toEqual({ userId: '1001' })
    // The swapped cookie reads for a minute more (requests on their way), then
    // never again; the person's other browsers still read until they swap theirs.
    expect(await sessionFrom(consoleEnv(), old, new Date(Date.now() + 30_000))).toEqual({
      userId: '1001'
    })
    expect(await sessionFrom(consoleEnv(), old, new Date(Date.now() + 120_000))).toBeUndefined()
    const phone = `${SESSION_COOKIE}=${await issueSession(consoleEnv(), '1001', new Date(Date.now() + 9_000))}`
    expect(await sessionFrom(consoleEnv(), phone, new Date(Date.now() + 120_000))).toEqual({
      userId: '1001'
    })
  })

  it('never swaps an old cookie from before the person deleted their data', async () => {
    const old = `${SESSION_COOKIE}=${await issueSession(consoleEnv(), '1001', new Date(Date.now() - 86_400_000))}`
    // Deleting your data drops the row; a later visit makes a new one.
    await seedUser('1001')
    expect(await sessionFrom(consoleEnv(), old, new Date())).toBeUndefined()
    const res = await api('/healthz', old)
    expect(res.headers.get('set-cookie')).toBeNull()
    expect(await count(SIGN_IN_TABLES.sessions)).toBe(0)
  })

  it('renews a kit session in its second half, and leaves a fresh one alone', async () => {
    await seedUser('1001')
    const fresh = await cookieFor('1001')
    expect((await api('/api/v1/me', fresh)).headers.get('set-cookie')).toBeNull()
    await env.DB.prepare(`UPDATE ${SIGN_IN_TABLES.sessions} SET expires_at = ?`)
      .bind(Date.now() + 86_400_000)
      .run()
    expect((await api('/api/v1/me', fresh)).headers.get('set-cookie')).toContain(
      fresh.slice(fresh.indexOf('=') + 1)
    )
  })

  it('swaps one old cookie once, however many requests carry it at once', async () => {
    await seedUser('1001')
    await env.DB.prepare(
      "INSERT INTO discord_tokens (user_id, access_token, refresh_token, expires_at) VALUES ('1001', 'a', 'r', 4102444800)"
    ).run()
    const later = new Date(Date.now() + 5_000)
    const old = `${SESSION_COOKIE}=${await issueSession(consoleEnv(), '1001', later)}`
    const sets = await Promise.all(
      [1, 2, 3].map(async () => (await api('/healthz', old)).headers.get('set-cookie'))
    )
    expect(new Set(sets).size).toBe(1)
    expect(await count(SIGN_IN_TABLES.sessions)).toBe(1)
    // A browser that never kept that answer gets a session again in the grace
    // minute, and is not signed out.
    const again = (await api('/healthz', old)).headers.get('set-cookie') ?? ''
    const token = /kith_session=([0-9a-f]{64});/.exec(again)?.[1]
    expect(token).toBeDefined()
    // The same session again, not a second one.
    expect(again).toBe(sets[0])
    expect(await count(SIGN_IN_TABLES.sessions)).toBe(1)
    // Signing out of it ends the old cookie too, grace or not.
    await endSession(consoleEnv(), `${SESSION_COOKIE}=${token}`)
    expect(await count(SIGN_IN_TABLES.sessions)).toBe(0)
    expect(await sessionFrom(consoleEnv(), old, new Date())).toBeUndefined()
    expect((await api('/healthz', old)).headers.get('set-cookie')).toBeNull()
    expect(await count(SIGN_IN_TABLES.sessions)).toBe(0)
  })

  it('signing out with a swapped old cookie ends the session it was swapped for', async () => {
    await seedUser('1001')
    await env.DB.prepare(
      "INSERT INTO discord_tokens (user_id, access_token, refresh_token, expires_at) VALUES ('1001', 'a', 'r', 4102444800)"
    ).run()
    const old = `${SESSION_COOKIE}=${await issueSession(consoleEnv(), '1001', new Date(Date.now() + 5_000))}`
    expect((await api('/healthz', old)).headers.get('set-cookie')).toMatch(
      /kith_session=[0-9a-f]{64};/
    )
    expect(await count(SIGN_IN_TABLES.sessions)).toBe(1)
    await endSession(consoleEnv(), old)
    expect(await count(SIGN_IN_TABLES.sessions)).toBe(0)
    expect((await api('/healthz', old)).headers.get('set-cookie')).toBeNull()
  })

  it('signing in again ends the session the browser held', async () => {
    await seedUser('1001')
    const before = await cookieFor('1001')
    const token = await issueLoginToken(consoleEnv(), '1001', new Date())
    const res = await app.fetch(
      new Request('https://kith.test/console/login/discord', {
        method: 'POST',
        headers: {
          cookie: before,
          origin: 'https://kith.test',
          'content-type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams({ t: token })
      }),
      consoleEnv()
    )
    expect(res.status).toBe(303)
    expect(await sessionFrom(consoleEnv(), before, new Date())).toBeUndefined()
    expect(await count(SIGN_IN_TABLES.sessions)).toBe(1)
  })

  it('signing out ends the kit session, not only the cookie', async () => {
    await seedUser('1001')
    const cookie = await cookieFor('1001')
    const res = await app.fetch(
      new Request('https://kith.test/console/logout', { method: 'POST', headers: { cookie } }),
      consoleEnv()
    )
    expect(res.status).toBe(302)
    expect(await sessionFrom(consoleEnv(), cookie, new Date())).toBeUndefined()
  })
})
