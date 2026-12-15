import { env } from 'cloudflare:test'
import { noteVisit } from '../src/circles/visits.ts'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Env } from '../src/env.ts'
import { db, schema } from '../src/db/index.ts'
import { createApp } from '../src/http/app.ts'
import { SESSION_COOKIE, issueSession } from '../src/console/cookies.ts'
import { forgetOrganisers, settleRoleLookups } from '../src/hub/organiser-seen.ts'
import { FIRST_CIRCLE_ID } from '../src/circles/index.ts'
import { SETTING_KEYS, setSetting } from '../src/db/settings.ts'
import { resetSettings } from './reset-settings.ts'

/**
 * The dashboard's Circle page: who runs a circle beside its owner, read and
 * changed by whoever runs it (canAct) and nobody else.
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
  const raw = body instanceof Uint8Array
  return app.fetch(
    new Request(`https://kith.test/api/v1${path}`, {
      method,
      headers: {
        ...(body === undefined || raw ? {} : { 'content-type': 'application/json' }),
        // A browser sends a file's length; the Worker refuses an upload without one.
        ...(raw ? { 'content-length': String(body.byteLength) } : {}),
        ...(cookie ? { cookie } : {}),
        ...headers
      },
      body: body === undefined ? null : raw ? body : JSON.stringify(body)
    }),
    testEnv()
  )
}

beforeEach(async () => {
  forgetOrganisers()
  // Nobody holds the server's organiser role.
  globalThis.fetch = (async () => Response.json({ roles: [] })) as typeof fetch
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
  await env.DB.prepare("UPDATE circles SET owner_user_id = 'owner-1' WHERE id = ?")
    .bind(FIRST_CIRCLE_ID)
    .run()
  await db(env)
    .insert(schema.circles)
    .values({ id: 'second', name: 'Second', slug: 'second' })
    .onConflictDoNothing()
  await env.DB.prepare(
    "UPDATE circles SET owner_user_id = NULL, guild_id = NULL WHERE id = 'second'"
  ).run()
  for (const id of ['owner-1', 'gm-1', 'p-1', 'org-2']) {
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
  await db(env).insert(schema.circleOrganisers).values({ circleId: 'second', userId: 'org-2' })
  await db(env)
    .insert(schema.campaigns)
    .values([
      {
        id: 'hollowmere',
        name: 'Hollowmere',
        kind: 'run',
        circleId: FIRST_CIRCLE_ID,
        state: 'RUNNING'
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

type Organisers = {
  owner: { id: string } | null
  organisers: { id: string; name: string }[]
  candidates: { id: string }[]
  role: boolean
}
const ids = (people: { id: string }[]) => people.map(p => p.id)

describe('the Circle page', () => {
  it('shows its owner, its organisers and who sits at its tables, to whoever runs it', async () => {
    const res = await call('GET', `/circles/${FIRST_CIRCLE_ID}/organisers`, await as('owner-1'))
    expect(res.status).toBe(200)
    const body = (await res.json()) as Organisers
    expect(body.owner?.id).toBe('owner-1')
    expect(body.organisers).toEqual([])
    expect(ids(body.candidates).sort()).toEqual(['gm-1', 'p-1'])
    expect(body.role).toBe(false)
  })

  it("is nobody else's: a GM of one of its tables, a player, another circle's organiser, a stranger", async () => {
    for (const who of ['gm-1', 'p-1', 'org-2']) {
      expect(
        (await call('GET', `/circles/${FIRST_CIRCLE_ID}/organisers`, await as(who))).status
      ).toBe(404)
      expect(
        (await call('PUT', `/circles/${FIRST_CIRCLE_ID}/organisers/p-1`, await as(who), {})).status
      ).toBe(404)
    }
    expect((await call('GET', `/circles/${FIRST_CIRCLE_ID}/organisers`)).status).toBe(401)
    expect((await call('GET', '/circles/nowhere/organisers', await as('owner-1'))).status).toBe(404)
    expect(
      await db(env)
        .select()
        .from(schema.circleOrganisers)
        .where(eq(schema.circleOrganisers.circleId, FIRST_CIRCLE_ID))
        .all()
    ).toEqual([])
  })

  it('adds an organiser, who can then run the circle, and says so in the audit log', async () => {
    const res = await call(
      'PUT',
      `/circles/${FIRST_CIRCLE_ID}/organisers/p-1`,
      await as('owner-1'),
      {}
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as Organisers
    expect(ids(body.organisers)).toEqual(['p-1'])
    expect(ids(body.candidates)).toEqual(['gm-1'])
    // Now they run it: they read the page, and every table in it is theirs to run.
    expect(
      (await call('GET', `/circles/${FIRST_CIRCLE_ID}/organisers`, await as('p-1'))).status
    ).toBe(200)
    const tables = (await (await call('GET', '/me/tables', await as('p-1'))).json()) as {
      tables: { id: string }[]
    }
    expect(ids(tables.tables)).toEqual(['hollowmere'])
    expect(await db(env).select().from(schema.auditLog).all()).toEqual([
      expect.objectContaining({
        actorUserId: 'owner-1',
        action: 'circle.organiser.add',
        targetType: 'circle',
        targetId: FIRST_CIRCLE_ID,
        detail: { userId: 'p-1' }
      })
    ])
    // Adding them again changes nothing.
    expect(
      (await call('PUT', `/circles/${FIRST_CIRCLE_ID}/organisers/p-1`, await as('owner-1'), {}))
        .status
    ).toBe(200)
    expect(await db(env).select().from(schema.auditLog).all()).toHaveLength(1)
  })

  it("takes anybody by their Discord id, signed in or not, and nothing that isn't one", async () => {
    const cookie = await as('owner-1')
    const res = await call(
      'PUT',
      `/circles/${FIRST_CIRCLE_ID}/organisers/123456789012345678`,
      cookie,
      {}
    )
    expect(res.status).toBe(200)
    expect(((await res.json()) as Organisers).organisers).toEqual([
      expect.objectContaining({ id: '123456789012345678', name: 'Discord user 123456789012345678' })
    ])
    for (const bad of ['somebody', '12', '1234567890123456789012']) {
      expect(
        (await call('PUT', `/circles/${FIRST_CIRCLE_ID}/organisers/${bad}`, cookie, {})).status
      ).toBe(400)
    }
  })

  it('never stores the owner as an organiser', async () => {
    const res = await call(
      'PUT',
      `/circles/${FIRST_CIRCLE_ID}/organisers/owner-1`,
      await as('owner-1'),
      {}
    )
    expect(((await res.json()) as Organisers).organisers).toEqual([])
    // And one who has since become its owner shows once, as its owner.
    await db(env)
      .insert(schema.circleOrganisers)
      .values({ circleId: FIRST_CIRCLE_ID, userId: 'owner-1' })
    expect(
      (
        (await (
          await call('GET', `/circles/${FIRST_CIRCLE_ID}/organisers`, await as('owner-1'))
        ).json()) as Organisers
      ).organisers
    ).toEqual([])
  })

  it('removes an organiser, and they stop running it', async () => {
    await db(env)
      .insert(schema.circleOrganisers)
      .values({ circleId: FIRST_CIRCLE_ID, userId: 'p-1' })
    const res = await call(
      'DELETE',
      `/circles/${FIRST_CIRCLE_ID}/organisers/p-1`,
      await as('owner-1'),
      {}
    )
    expect(res.status).toBe(200)
    expect(((await res.json()) as Organisers).organisers).toEqual([])
    expect(
      (await call('GET', `/circles/${FIRST_CIRCLE_ID}/organisers`, await as('p-1'))).status
    ).toBe(404)
    expect(await db(env).select().from(schema.auditLog).all()).toEqual([
      expect.objectContaining({ action: 'circle.organiser.remove', detail: { userId: 'p-1' } })
    ])
  })

  it('lets an organiser add another, but never remove the last one who runs it', async () => {
    // The second circle has no owner: org-2 is all it has.
    const cookie = await as('org-2')
    const last = await call('DELETE', '/circles/second/organisers/org-2', cookie, {})
    expect(last.status).toBe(409)
    expect(await db(env).select().from(schema.auditLog).all()).toEqual([])
    expect(
      ids(
        await db(env)
          .select({ id: schema.circleOrganisers.userId })
          .from(schema.circleOrganisers)
          .where(eq(schema.circleOrganisers.circleId, 'second'))
          .all()
      )
    ).toEqual(['org-2'])
    expect((await call('PUT', '/circles/second/organisers/gm-1', cookie, {})).status).toBe(200)
    expect((await call('DELETE', '/circles/second/organisers/org-2', cookie, {})).status).toBe(200)
    expect((await call('GET', '/circles/second/organisers', cookie)).status).toBe(404)
  })

  it('reads a big circle: more tables and people than D1 binds in one statement', async () => {
    const many = Array.from({ length: 220 }, (_, i) => `big-${String(i).padStart(3, '0')}`)
    for (let i = 0; i < many.length; i += 5) {
      const part = many.slice(i, i + 5)
      await db(env)
        .insert(schema.users)
        .values(part.map(id => ({ discordId: id, username: id, feedToken: `t${id}` })))
      await db(env)
        .insert(schema.campaigns)
        .values(
          part.map(id => ({
            id,
            name: id,
            kind: 'run' as const,
            circleId: FIRST_CIRCLE_ID,
            state: 'RUNNING' as const
          }))
        )
      await db(env)
        .insert(schema.campaignMembers)
        .values(part.map(id => ({ campaignId: id, userId: id, role: 'player' as const })))
      // The first half run it; everybody sits at a table of its.
      if (i < 110)
        await db(env)
          .insert(schema.circleOrganisers)
          .values(part.map(id => ({ circleId: FIRST_CIRCLE_ID, userId: id })))
    }
    const res = await call('GET', `/circles/${FIRST_CIRCLE_ID}/organisers`, await as('owner-1'))
    expect(res.status).toBe(200)
    const body = (await res.json()) as Organisers
    expect(body.organisers).toHaveLength(110)
    expect(ids(body.candidates).sort()).toEqual([...many.slice(110), 'gm-1', 'p-1'])
  })

  it('says a server role counts only when the circle has a server to read it in', async () => {
    const cookie = await as('owner-1')
    await setSetting(env, SETTING_KEYS.organiserRoleId, 'role-1', FIRST_CIRCLE_ID)
    expect(
      (
        (await (
          await call('GET', `/circles/${FIRST_CIRCLE_ID}/organisers`, cookie)
        ).json()) as Organisers
      ).role
    ).toBe(false)
    await setSetting(env, SETTING_KEYS.guildId, 'g1', FIRST_CIRCLE_ID)
    expect(
      (
        (await (
          await call('GET', `/circles/${FIRST_CIRCLE_ID}/organisers`, cookie)
        ).json()) as Organisers
      ).role
    ).toBe(true)
  })

  it('keeps the last organiser even when the server has an organiser role, which nobody may hold', async () => {
    await setSetting(env, SETTING_KEYS.organiserRoleId, 'role-1', 'second')
    await setSetting(env, SETTING_KEYS.guildId, 'g2', 'second')
    expect(
      (await call('DELETE', '/circles/second/organisers/org-2', await as('org-2'), {})).status
    ).toBe(409)
    await db(env).insert(schema.circleOrganisers).values({ circleId: 'second', userId: 'gm-1' })
    expect(
      (await call('DELETE', '/circles/second/organisers/org-2', await as('gm-1'), {})).status
    ).toBe(200)
    expect(
      (await call('DELETE', '/circles/second/organisers/gm-1', await as('gm-1'), {})).status
    ).toBe(409)
  })

  it("lists a circle somebody runs only through its server's role, seat or no seat", async () => {
    await setSetting(env, SETTING_KEYS.organiserRoleId, 'role-1', 'second')
    await setSetting(env, SETTING_KEYS.guildId, 'g2', 'second')
    // p-1 holds the role in the second circle's server, and sits at none of its tables.
    let asked = 0
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      asked += 1
      return Response.json({
        roles: String(input).includes('/guilds/g2/members/p-1') ? ['role-1'] : []
      })
    }) as typeof fetch
    const circles = async (who: string) =>
      (
        (await (await call('GET', '/me', await as(who))).json()) as {
          circles: { id: string; role: string }[]
        }
      ).circles
    // Asked by name, the one circle's role is waited for.
    expect(await (await call('GET', '/circles/second', await as('p-1'))).json()).toMatchObject({
      id: 'second',
      role: 'organiser'
    })
    forgetOrganisers()
    // Found by /me only once Kith has seen them in that server (a command or a button there):
    // with the bot in many servers, /me never asks them all.
    expect((await circles('p-1')).map(c => c.id)).not.toContain('second')
    await settleRoleLookups()
    expect((await circles('p-1')).map(c => c.id)).not.toContain('second')
    await noteVisit(env, 'p-1', 'g2', new Date())
    forgetOrganisers()
    // Found by /me, it is never waited for: the first read starts the lookup, the next one knows.
    expect((await circles('p-1')).map(c => c.id)).not.toContain('second')
    await settleRoleLookups()
    expect(await circles('p-1')).toContainEqual(
      expect.objectContaining({ id: 'second', role: 'organiser' })
    )
    // Remembered: a third read asks Discord nothing more.
    const before = asked
    await circles('p-1')
    expect(asked).toBe(before)
    // Gone stale, the last answer still stands while a fresh one is fetched: it never flickers off.
    const realNow = Date.now
    Date.now = () => realNow() + 61_000
    try {
      expect(await circles('p-1')).toContainEqual(
        expect.objectContaining({ id: 'second', role: 'organiser' })
      )
      await settleRoleLookups()
      expect(asked).toBe(before + 1)
    } finally {
      Date.now = realNow
    }
    // Past five minutes stale it is no longer served: "no" until a fresh lookup lands.
    Date.now = () => realNow() + 10 * 60_000
    try {
      expect((await circles('p-1')).map(c => c.id)).not.toContain('second')
      await settleRoleLookups()
      expect(await circles('p-1')).toContainEqual(
        expect.objectContaining({ id: 'second', role: 'organiser' })
      )
    } finally {
      Date.now = realNow
    }
    // A refresh that fails forgets the answer rather than serving it on.
    globalThis.fetch = (async () => new Response('down', { status: 500 })) as typeof fetch
    Date.now = () => realNow() + 11 * 60_000 + 61_000
    try {
      await circles('p-1')
      await settleRoleLookups()
      expect((await circles('p-1')).map(c => c.id)).not.toContain('second')
    } finally {
      Date.now = realNow
    }
    // Nobody else gets it from the role: gm-1 holds none.
    await circles('gm-1')
    await settleRoleLookups()
    expect((await circles('gm-1')).map(c => c.id)).not.toContain('second')
    expect((await call('GET', '/circles/second', await as('gm-1'))).status).toBe(404)
  })

  it('shows an organiser Kith stores at once, even where the old answer was remembered', async () => {
    const roleOf = async () =>
      (
        (await (await call('GET', '/me', await as('p-1'))).json()) as {
          circles: { id: string; role: string }[]
        }
      ).circles.find(c => c.id === FIRST_CIRCLE_ID)?.role
    expect(await roleOf()).toBe('member')
    // Written straight to D1, as another isolate would: nothing here is told to forget.
    await db(env)
      .insert(schema.circleOrganisers)
      .values({ circleId: FIRST_CIRCLE_ID, userId: 'p-1' })
    expect(await roleOf()).toBe('organiser')
    await db(env).delete(schema.circleOrganisers).where(eq(schema.circleOrganisers.userId, 'p-1'))
    expect(await roleOf()).toBe('member')
  })

  it('is a write only from Kith itself', async () => {
    const cookie = await as('owner-1')
    expect(
      (
        await call(
          'PUT',
          `/circles/${FIRST_CIRCLE_ID}/organisers/p-1`,
          cookie,
          {},
          { origin: 'https://evil.test' }
        )
      ).status
    ).toBe(403)
    expect((await call('PUT', `/circles/${FIRST_CIRCLE_ID}/organisers/p-1`, cookie)).status).toBe(
      415
    )
  })
})
