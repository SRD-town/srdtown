import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Env } from '../src/env.ts'
import { db, schema } from '../src/db/index.ts'
import { createApp } from '../src/http/app.ts'
import { SESSION_COOKIE, issueSession } from '../src/console/cookies.ts'
import { forgetOrganisers } from '../src/hub/organiser-seen.ts'
import { FIRST_CIRCLE_ID } from '../src/circles/index.ts'
import { resetSettings } from './reset-settings.ts'

/**
 * The dashboard's Discord pickers: a circle's channels and roles, and its
 * people found by name, for whoever runs it, so nobody pastes an id.
 */
const app = createApp()
const realFetch = globalThis.fetch

function testEnv() {
  return {
    ...env,
    CONSOLE_SESSION_SECRET: 'a-secret',
    DISCORD_APPLICATION_ID: 'app-1',
    DISCORD_CLIENT_SECRET: 'shh',
    DISCORD_BOT_TOKEN: 'bot-token'
  } as Env
}

async function get(path: string, userId: string) {
  const cookie = `${SESSION_COOKIE}=${await issueSession(testEnv(), userId, new Date())}`
  return app.fetch(
    new Request(`https://kith.test/api/v1${path}`, { headers: { cookie } }),
    testEnv()
  )
}

beforeEach(async () => {
  forgetOrganisers()
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input)
    if (url.endsWith('/channels')) {
      return Response.json([
        { id: 'c-text', name: 'general', type: 0 },
        { id: 'c-voice', name: 'Table', type: 2 },
        { id: 'c-cat', name: 'Games', type: 4 }
      ])
    }
    if (url.endsWith('/roles')) {
      return Response.json([
        { id: 'guild-1', name: '@everyone', managed: false },
        { id: 'r-gm', name: 'GM', managed: false },
        { id: 'r-bot', name: 'Kith', managed: true }
      ])
    }
    if (url.includes('/members/search')) return Response.json([])
    return Response.json({ roles: [] })
  }) as typeof fetch
  for (const table of [
    'audit_log',
    'campaign_members',
    'campaigns',
    'discord_tokens',
    'users',
    'circle_organisers'
  ]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run()
  }
  await resetSettings()
  await env.DB.prepare(
    "UPDATE circles SET owner_user_id = 'owner-1', guild_id = 'guild-1' WHERE id = ?"
  )
    .bind(FIRST_CIRCLE_ID)
    .run()
  await db(env)
    .insert(schema.circles)
    .values({ id: 'second', name: 'Second', slug: 'second' })
    .onConflictDoNothing()
  await env.DB.prepare(
    "UPDATE circles SET owner_user_id = 'owner-2', guild_id = NULL WHERE id = 'second'"
  ).run()
  for (const [id, name] of [
    ['owner-1', 'Owner'],
    ['owner-2', 'Second owner'],
    ['p-1', 'Mara'],
    ['p-2', 'Marcus'],
    ['p-3', '50%off']
  ] as const) {
    await db(env)
      .insert(schema.users)
      .values({ discordId: id, username: `u${id}`, globalName: name, feedToken: `t${id}` })
    await db(env)
      .insert(schema.discordTokens)
      .values({
        userId: id,
        accessToken: 'at',
        refreshToken: 'rt',
        expiresAt: Math.floor(Date.now() / 1000) + 86_400
      })
  }
  await db(env).insert(schema.campaigns).values({
    id: 'elsewhere',
    name: 'Elsewhere',
    kind: 'run',
    circleId: 'second',
    state: 'RUNNING'
  })
  await db(env)
    .insert(schema.campaignMembers)
    .values(
      ['p-1', 'p-2', 'p-3'].map(userId => ({
        campaignId: 'elsewhere',
        userId,
        role: 'player' as const
      }))
    )
})

afterEach(() => {
  globalThis.fetch = realFetch
})

describe('GET /v1/circles/{id}/server', () => {
  it("lists the server's text and voice channels and the roles a person can hold", async () => {
    const res = await get(`/circles/${FIRST_CIRCLE_ID}/server`, 'owner-1')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      connected: true,
      channels: [
        { id: 'c-text', name: 'general', voice: false },
        { id: 'c-voice', name: 'Table', voice: true }
      ],
      roles: [{ id: 'r-gm', name: 'GM' }]
    })
  })

  it('says a circle with no server is not connected, so the page asks for an id', async () => {
    const res = await get('/circles/second/server', 'owner-2')
    expect(await res.json()).toEqual({ connected: false, channels: [], roles: [] })
  })

  it("shows nothing to somebody who doesn't run the circle", async () => {
    expect((await get('/circles/second/server', 'p-1')).status).toBe(404)
  })
})

describe('GET /v1/circles/{id}/server/people', () => {
  it("finds people at the circle's tables by the start of their name", async () => {
    const res = await get('/circles/second/server/people?q=Mar', 'owner-2')
    const body = (await res.json()) as { people: { id: string; name: string }[] }
    expect(body.people.map(p => p.name).sort()).toEqual(['Mara', 'Marcus'])
  })

  it('reads a typed % as a letter, not a wildcard', async () => {
    const all = (await (
      await get(`/circles/second/server/people?q=${encodeURIComponent('%')}`, 'owner-2')
    ).json()) as { people: unknown[] }
    expect(all.people).toEqual([])
    const off = (await (
      await get(`/circles/second/server/people?q=${encodeURIComponent('50%')}`, 'owner-2')
    ).json()) as { people: { id: string }[] }
    expect(off.people.map(p => p.id)).toEqual(['p-3'])
  })

  it("shows nobody to somebody who doesn't run the circle", async () => {
    expect((await get('/circles/second/server/people?q=Mar', 'p-1')).status).toBe(404)
  })
})
