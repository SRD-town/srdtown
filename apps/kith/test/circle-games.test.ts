import { env } from 'cloudflare:test'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Env } from '../src/env.ts'
import { db, schema } from '../src/db/index.ts'
import { createApp } from '../src/http/app.ts'
import { SESSION_COOKIE, issueSession } from '../src/console/cookies.ts'
import { forgetOrganisers } from '../src/hub/organiser-seen.ts'
import { FIRST_CIRCLE_ID } from '../src/circles/index.ts'
import { resetSettings } from './reset-settings.ts'

/**
 * What whoever runs a circle makes in it from the dashboard: a new table, and
 * the circle's games. A table's GM runs that table, not the circle.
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

async function as(userId: string) {
  return `${SESSION_COOKIE}=${await issueSession(testEnv(), userId, new Date())}`
}

function call(
  method: string,
  path: string,
  cookie?: string,
  body?: unknown,
  headers: Record<string, string> = {}
) {
  return app.fetch(
    new Request(`https://kith.test/api/v1${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(cookie ? { cookie } : {}),
        ...headers
      },
      body: body === undefined ? null : JSON.stringify(body)
    }),
    testEnv()
  )
}

type Games = {
  games: { id: string; name: string; circleId?: string; tables: { id: string; name: string }[] }[]
}

beforeEach(async () => {
  forgetOrganisers()
  globalThis.fetch = (async () => Response.json({ roles: [] })) as typeof fetch
  for (const table of [
    'audit_log',
    'signups',
    'campaign_members',
    'campaigns',
    'games',
    'discord_tokens',
    'users',
    'circle_organisers'
  ]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run()
  }
  await resetSettings()
  await env.DB.prepare("UPDATE circles SET owner_user_id = 'owner-1' WHERE id = ?")
    .bind(FIRST_CIRCLE_ID)
    .run()
  await db(env)
    .insert(schema.circles)
    .values({ id: 'second', name: 'Second', slug: 'second' })
    .onConflictDoNothing()
  await env.DB.prepare(
    "UPDATE circles SET owner_user_id = 'owner-2', guild_id = NULL WHERE id = 'second'"
  ).run()
  for (const id of ['owner-1', 'owner-2', 'gm-1', 'p-1']) {
    await db(env)
      .insert(schema.users)
      .values({ discordId: id, username: `u${id}`, feedToken: `t${id}` })
    await db(env)
      .insert(schema.discordTokens)
      .values({
        userId: id,
        accessToken: 'at',
        refreshToken: 'rt',
        expiresAt: Math.floor(Date.now() / 1000) + 86_400
      })
  }
  await db(env)
    .insert(schema.games)
    .values([
      { id: 'mothership', name: 'Mothership', circleId: FIRST_CIRCLE_ID },
      { id: 'theirs', name: 'Theirs', circleId: 'second' }
    ])
  await db(env)
    .insert(schema.campaigns)
    .values([
      {
        id: 'hollowmere',
        name: 'Hollowmere',
        kind: 'run',
        circleId: FIRST_CIRCLE_ID,
        state: 'FORMING'
      },
      { id: 'elsewhere', name: 'Elsewhere', kind: 'run', circleId: 'second', state: 'RUNNING' }
    ])
  await db(env)
    .insert(schema.campaignMembers)
    .values([
      { campaignId: 'hollowmere', userId: 'gm-1', role: 'gm' },
      { campaignId: 'hollowmere', userId: 'p-1', role: 'player' }
    ])
})

afterEach(() => {
  globalThis.fetch = realFetch
})

describe('making things in a circle you run', () => {
  it("makes a forming table in that circle, run by default, under the maker's name", async () => {
    const res = await call('POST', `/circles/${FIRST_CIRCLE_ID}/campaigns`, await as('owner-1'), {
      name: 'Saltmarsh Nights',
      gameId: 'mothership'
    })
    expect(res.status).toBe(201)
    const { id } = (await res.json()) as { id: string }
    const row = await db(env)
      .select()
      .from(schema.campaigns)
      .where(eq(schema.campaigns.id, id))
      .get()
    expect(row).toMatchObject({
      name: 'Saltmarsh Nights',
      kind: 'run',
      state: 'FORMING',
      circleId: FIRST_CIRCLE_ID,
      gameId: 'mothership'
    })
    const second = await call('POST', '/circles/second/campaigns', await as('owner-2'), {
      name: 'Over There'
    })
    const made = await db(env)
      .select()
      .from(schema.campaigns)
      .where(eq(schema.campaigns.id, ((await second.json()) as { id: string }).id))
      .get()
    expect(made?.circleId).toBe('second')
  })

  it('makes a test table of a test game', async () => {
    await env.DB.prepare("UPDATE games SET staging = 1 WHERE id = 'mothership'").run()
    const res = await call('POST', `/circles/${FIRST_CIRCLE_ID}/campaigns`, await as('owner-1'), {
      name: 'Trial run',
      gameId: 'mothership'
    })
    const { id } = (await res.json()) as { id: string }
    expect(
      (await db(env).select().from(schema.campaigns).where(eq(schema.campaigns.id, id)).get())
        ?.staging
    ).toBe(1)
  })

  it("won't flip a game a table plays to or from a test", async () => {
    await env.DB.prepare(
      "UPDATE campaigns SET game_id = 'mothership' WHERE id = 'hollowmere'"
    ).run()
    const res = await call(
      'PUT',
      `/circles/${FIRST_CIRCLE_ID}/games/mothership`,
      await as('owner-1'),
      { name: 'Mothership', staging: true }
    )
    expect(res.status).toBe(400)
    expect(
      (await db(env).select().from(schema.games).where(eq(schema.games.id, 'mothership')).get())
        ?.staging
    ).toBe(0)
  })

  it("refuses another circle's game, and no name", async () => {
    const cookie = await as('owner-1')
    expect(
      (
        await call('POST', `/circles/${FIRST_CIRCLE_ID}/campaigns`, cookie, {
          name: 'X',
          gameId: 'theirs'
        })
      ).status
    ).toBe(400)
    expect(
      (await call('POST', `/circles/${FIRST_CIRCLE_ID}/campaigns`, cookie, { name: ' ' })).status
    ).toBe(400)
  })

  it("is nobody else's: a table's GM, a player, another circle's owner, nobody signed in", async () => {
    for (const who of ['gm-1', 'p-1', 'owner-2']) {
      const cookie = await as(who)
      expect(
        (await call('POST', `/circles/${FIRST_CIRCLE_ID}/campaigns`, cookie, { name: 'Mine now' }))
          .status
      ).toBe(404)
      expect((await call('GET', `/circles/${FIRST_CIRCLE_ID}/games`, cookie)).status).toBe(404)
      expect(
        (await call('POST', `/circles/${FIRST_CIRCLE_ID}/games`, cookie, { name: 'Mine' })).status
      ).toBe(404)
      expect(
        (await call('DELETE', `/circles/${FIRST_CIRCLE_ID}/games/mothership`, cookie, {})).status
      ).toBe(404)
    }
    expect((await call('GET', `/circles/${FIRST_CIRCLE_ID}/games`)).status).toBe(401)
    expect(
      (
        await call(
          'POST',
          `/circles/${FIRST_CIRCLE_ID}/campaigns`,
          await as('owner-1'),
          { name: 'X' },
          { origin: 'https://evil.test' }
        )
      ).status
    ).toBe(403)
  })

  it("lists only that circle's games, with how many tables play each", async () => {
    await env.DB.prepare(
      "UPDATE campaigns SET game_id = 'mothership' WHERE id = 'hollowmere'"
    ).run()
    const res = await call('GET', `/circles/${FIRST_CIRCLE_ID}/games`, await as('owner-1'))
    expect(res.status).toBe(200)
    expect(((await res.json()) as Games).games.map(g => [g.id, g.tables.map(t => t.id)])).toEqual([
      ['mothership', ['hollowmere']]
    ])
  })

  it('adds, changes and deletes a game, and never one a table plays or another circle keeps', async () => {
    const cookie = await as('owner-1')
    const added = await call('POST', `/circles/${FIRST_CIRCLE_ID}/games`, cookie, {
      name: 'Cairn',
      maxPlayers: 5
    })
    expect(added.status).toBe(201)
    const cairn = ((await added.json()) as Games).games.find(g => g.name === 'Cairn')
    expect(cairn).toBeDefined()
    const row = await db(env)
      .select()
      .from(schema.games)
      .where(eq(schema.games.id, cairn!.id))
      .get()
    expect(row?.circleId).toBe(FIRST_CIRCLE_ID)
    expect(
      (await call('POST', `/circles/${FIRST_CIRCLE_ID}/games`, cookie, { name: 'cairn' })).status
    ).toBe(409)
    // A name that slugs to it is the same game, and is refused rather than written over it.
    expect(
      (
        await call('POST', `/circles/${FIRST_CIRCLE_ID}/games`, cookie, {
          name: 'Cairn!',
          maxPlayers: 2
        })
      ).status
    ).toBe(409)
    expect(
      await db(env).select().from(schema.games).where(eq(schema.games.id, cairn!.id)).get()
    ).toMatchObject({ name: 'Cairn', maxPlayers: 5 })
    expect(
      (
        await call('PUT', `/circles/${FIRST_CIRCLE_ID}/games/${cairn!.id}`, cookie, {
          name: 'Cairn',
          maxPlayers: 6
        })
      ).status
    ).toBe(200)
    expect(
      (await db(env).select().from(schema.games).where(eq(schema.games.id, cairn!.id)).get())
        ?.maxPlayers
    ).toBe(6)
    expect(
      (await call('PUT', `/circles/${FIRST_CIRCLE_ID}/games/theirs`, cookie, { name: 'Mine' }))
        .status
    ).toBe(404)
    expect(
      (await call('DELETE', `/circles/${FIRST_CIRCLE_ID}/games/theirs`, cookie, {})).status
    ).toBe(404)
    await env.DB.prepare(
      "UPDATE campaigns SET game_id = 'mothership' WHERE id = 'hollowmere'"
    ).run()
    expect(
      (await call('DELETE', `/circles/${FIRST_CIRCLE_ID}/games/mothership`, cookie, {})).status
    ).toBe(409)
    const gone = await call('DELETE', `/circles/${FIRST_CIRCLE_ID}/games/${cairn!.id}`, cookie, {})
    expect(gone.status).toBe(200)
    expect(((await gone.json()) as Games).games.map(g => g.id)).toEqual(['mothership'])
  })
})
