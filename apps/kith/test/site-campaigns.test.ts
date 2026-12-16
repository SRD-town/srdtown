import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test'
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, schema } from '../src/db/index.ts'
import type { Env } from '../src/env.ts'
import { VIEWER_HEADER, gatewayFetch } from '../src/gateway/index.ts'
import { siteCampaign, siteCampaignInput } from '../src/site-campaigns.ts'

/**
 * A campaign made on a game site gets its Kith side at once
 * (`src/site-campaigns.ts`): a table in its GM's own circle, hidden until
 * they have signed in, then linked to the site as a back-ported one is.
 */

const GM = '222222222222222222'
const AT = Math.floor(Date.now() / 1000)

const asked: unknown[] = []
const sites = (): Env =>
  ({
    ...env,
    SALVAGEUNION: {
      adopt: async (input: unknown) => {
        asked.push(input)
        return { ok: true, url: 'https://salvageunion.io/campaigns/g-9' }
      }
    },
    DUALITY_TOWN: undefined
  }) as unknown as Env

async function post(body: unknown, viewer: string | undefined = GM, method = 'POST') {
  const headers = new Headers({ 'content-type': 'application/json' })
  if (viewer) headers.set(VIEWER_HEADER, viewer)
  const ctx = createExecutionContext()
  const res = await gatewayFetch(
    new Request('https://kith/v1/site-campaigns', {
      method,
      headers,
      ...(method === 'POST' ? { body: JSON.stringify(body) } : {})
    }),
    sites(),
    ctx,
    { site: 'salvageunion' }
  )
  await waitOnExecutionContext(ctx)
  return res
}

const campaign = (id: string) =>
  db(env).select().from(schema.campaigns).where(eq(schema.campaigns.id, id)).get()

beforeEach(async () => {
  asked.length = 0
  for (const table of [
    'site_backports',
    'links',
    'audit_log',
    'campaign_members',
    'campaigns',
    'sign_in_sessions',
    'sign_in_accounts'
  ]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run()
  }
  await env.DB.prepare('DELETE FROM circles WHERE owner_user_id = ?1').bind(GM).run()
  await env.DB.prepare('DELETE FROM users WHERE discord_id = ?1').bind(GM).run()
})

describe('a campaign made on a site', () => {
  it('gets a hidden table in a new "My tables" circle of its GM, and a back-port row', async () => {
    const made = await siteCampaign(env, 'salvageunion', GM, {
      siteCampaignId: 'g-9',
      name: 'The Salt Road'
    })
    expect(made).toEqual({ campaignId: 'the-salt-road', created: true })
    const table = await campaign('the-salt-road')
    expect(table).toMatchObject({ name: 'The Salt Road', kind: 'run', visibility: 'organisers' })
    const circle = await db(env)
      .select()
      .from(schema.circles)
      .where(eq(schema.circles.id, table?.circleId ?? ''))
      .get()
    expect(circle).toMatchObject({ name: 'My tables', ownerUserId: GM })
    const row = await db(env).select().from(schema.siteBackports).get()
    expect(row).toMatchObject({
      site: 'salvageunion',
      siteCampaignId: 'g-9',
      campaignId: 'the-salt-road',
      gmUserId: GM,
      state: 'waiting'
    })
  })

  it('answers the same table when asked again, and uses the circle the GM already has', async () => {
    const first = await siteCampaign(env, 'salvageunion', GM, { siteCampaignId: 'g-9', name: 'A' })
    const again = await siteCampaign(env, 'salvageunion', GM, { siteCampaignId: 'g-9', name: 'A' })
    expect(again).toEqual({ campaignId: first.campaignId, created: false })
    const other = await siteCampaign(env, 'salvageunion', GM, { siteCampaignId: 'g-10', name: 'A' })
    expect(other.campaignId).not.toBe(first.campaignId)
    expect(other.campaignId).toMatch(/^a-/)
    const tables = await db(env).select().from(schema.campaigns).all()
    expect(new Set(tables.map(t => t.circleId)).size).toBe(1)
  })

  it('makes an id from a name with no Latin letters', async () => {
    const made = await siteCampaign(env, 'salvageunion', GM, {
      siteCampaignId: 'g-9',
      name: '鉄の道'
    })
    expect(made.campaignId).toBe('table')
  })
})

describe('POST /v1/site-campaigns through the gateway', () => {
  it('makes it, and asks the site to link it at once for a GM who has signed in', async () => {
    await db(env).insert(schema.users).values({ discordId: GM, username: 'gm', feedToken: 't-gm2' })
    await db(env)
      .insert(schema.signInAccounts)
      .values({ accountId: `acc-${GM}`, discordId: GM, createdAt: AT, updatedAt: AT })
    const res = await post({ siteCampaignId: 'g-9', name: 'The Salt Road' })
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ campaignId: 'the-salt-road' })
    expect(asked).toEqual([{ discordId: GM, gameId: 'g-9', kithCampaignId: 'the-salt-road' }])
    expect((await campaign('the-salt-road'))?.visibility).toBe('members')
    const again = await post({ siteCampaignId: 'g-9', name: 'The Salt Road' })
    expect(again.status).toBe(200)
  })

  it('keeps it hidden and asks nothing for a GM who has never signed in', async () => {
    const res = await post({ siteCampaignId: 'g-9', name: 'The Salt Road' })
    expect(res.status).toBe(201)
    expect(asked).toEqual([])
    expect((await campaign('the-salt-road'))?.visibility).toBe('organisers')
  })

  it('refuses an ask with no GM or no name, and any other method', async () => {
    expect((await post({ siteCampaignId: 'g-9', name: 'x' }, '')).status).toBe(400)
    expect((await post({ siteCampaignId: 'g-9', name: '  ' })).status).toBe(400)
    expect((await post({ name: 'x' })).status).toBe(400)
    expect((await post(undefined, GM, 'GET')).status).toBe(404)
  })

  it('reads an ask as trimmed words within their limits', () => {
    expect(siteCampaignInput({ siteCampaignId: ' g ', name: ' N ' })).toEqual({
      siteCampaignId: 'g',
      name: 'N'
    })
    expect(typeof siteCampaignInput({ siteCampaignId: 'g', name: 'x'.repeat(101) })).toBe('string')
  })
})
