import { describe, expect, test } from 'bun:test'
import {
  kithCampaignId,
  kithCampaignUrl,
  kithChannel,
  kithClient,
  managedTable
} from '../src/index'

const entry = {
  sessionId: 's1',
  title: 'Session 4',
  startsAt: 1_800_000_000_000,
  endsAt: 1_800_010_800_000,
  day: '2027-01-15',
  dayLabel: 'Fri 15 Jan',
  state: 'SCHEDULED',
  location: null,
  campaignId: 'c1',
  rosterSize: 4,
  tally: { in: 2, out: 0, maybe: 1, noReply: 1 },
  quorum: {
    rule: 'quorum',
    required: 3,
    saidIn: 2,
    roster: 4,
    met: false,
    confirmed: false,
    state: 'SCHEDULED',
    slipped: false
  },
  inJeopardy: false,
  mine: true,
  canAnswer: true,
  myIntent: 'in',
  circleId: 'k1',
  role: 'player'
}

const campaign = {
  id: 'c1',
  listing: { name: 'The Hollow Crown' },
  member: true,
  canEdit: false
}

/** A Kith that answers each path from a table, and anything else with a 404. */
function kith(answers: Record<string, [number, unknown]>) {
  return kithClient({
    fetch: async request => {
      const path = new URL(request.url).pathname.replace('/api/v1', '')
      const [status, body] = answers[path] ?? [
        404,
        { error: { code: 'not_found', message: 'No.' } }
      ]
      return new Response(JSON.stringify(body), { status })
    }
  })
}

describe('kithCampaignId', () => {
  test("reads a table's kith.town address, with or without a page after it", () => {
    expect(kithCampaignId('https://kith.town/table/campaign/c1')).toBe('c1')
    expect(kithCampaignId(' https://kith.town/table/campaign/c1/lore ')).toBe('c1')
    expect(kithCampaignId('c1')).toBe('c1')
    expect(kithCampaignId('kith.town/table/campaign/c1')).toBe('c1')
    expect(kithCampaignId('https://www.kith.town/table/campaign/c1')).toBe('c1')
  })

  test('refuses another site, another kind of page, and nonsense', () => {
    expect(kithCampaignId('https://kith.example/table/campaign/c1')).toBeUndefined()
    expect(kithCampaignId('https://kith.town/games/hollow')).toBeUndefined()
    expect(kithCampaignId('https://kith.town/table/campaign/a%2Fb')).toBeUndefined()
    expect(kithCampaignId('two words')).toBeUndefined()
    expect(kithCampaignId('ftp://kith.town/table/campaign/c1')).toBeUndefined()
    expect(kithCampaignId('https://kith.town:8443/table/campaign/c1')).toBeUndefined()
  })

  test('round-trips its own address', () => {
    expect(kithCampaignId(kithCampaignUrl('c1'))).toBe('c1')
  })
})

describe('kithChannel', () => {
  test('reads a Discord channel link, and nothing else', () => {
    expect(
      kithChannel('https://discord.com/channels/111111111111111111/222222222222222222')
    ).toEqual({
      guildId: '111111111111111111',
      channelId: '222222222222222222'
    })
    expect(kithChannel(null)).toBeNull()
    expect(kithChannel('https://discord.com/channels/@me/222222222222222222')).toBeNull()
    expect(
      kithChannel('https://evil.example/channels/111111111111111111/222222222222222222')
    ).toBeNull()
  })
})

describe('managedTable', () => {
  test('is the name, address, seat and next session', async () => {
    const table = await managedTable(
      kith({
        '/campaigns/c1': [200, campaign],
        '/campaigns/c1/sessions': [200, { upcoming: [entry], past: [] }]
      }),
      'c1'
    )
    expect(table).toEqual({
      campaignId: 'c1',
      name: 'The Hollow Crown',
      url: 'https://kith.town/table/campaign/c1',
      member: true,
      runs: false,
      next: entry as never,
      upcoming: [],
      channel: null,
      recent: []
    })
  })

  test('carries its channel and its last three played sessions with their recaps', async () => {
    const played = (n: number) => ({
      sessionId: `p${n}`,
      number: n,
      startsAt: 1_700_000_000 - n,
      title: null,
      recaps:
        n === 4
          ? [
              {
                author: { id: '1', name: 'Ash', avatarUrl: null },
                body: 'We lit the lanterns.',
                writtenAt: 1
              }
            ]
          : []
    })
    const table = await managedTable(
      kith({
        '/campaigns/c1': [
          200,
          {
            ...campaign,
            listing: {
              name: 'The Hollow Crown',
              channelUrl: 'https://discord.com/channels/111111111111111111/222222222222222222'
            }
          }
        ],
        '/campaigns/c1/sessions': [200, { upcoming: [], past: [4, 3, 2, 1].map(played) }]
      }),
      'c1'
    )
    expect(table?.channel).toEqual({
      guildId: '111111111111111111',
      channelId: '222222222222222222'
    })
    expect(table?.recent.map(s => s.sessionId)).toEqual(['p4', 'p3', 'p2'])
    expect(table?.recent[0]?.recaps[0]?.body).toBe('We lit the lanterns.')
  })

  test('carries up to three sessions after the next', async () => {
    const at = (n: number) => ({ ...entry, sessionId: `u${n}`, startsAt: 1_800_000_000 + n })
    const table = await managedTable(
      kith({
        '/campaigns/c1': [200, campaign],
        '/campaigns/c1/sessions': [200, { upcoming: [1, 2, 3, 4, 5].map(at), past: [] }]
      }),
      'c1'
    )
    expect(table?.next?.sessionId).toBe('u1')
    expect(table?.upcoming.map(s => s.sessionId)).toEqual(['u2', 'u3', 'u4'])
  })

  test('says nothing is scheduled when nothing is', async () => {
    const table = await managedTable(
      kith({
        '/campaigns/c1': [200, { ...campaign, canEdit: true }],
        '/campaigns/c1/sessions': [200, { upcoming: [], past: [] }]
      }),
      'c1'
    )
    expect(table?.next).toBeNull()
    expect(table?.runs).toBe(true)
  })

  test("is null when Kith has no such table, so the site's game plays on", async () => {
    expect(await managedTable(kith({}), 'c1')).toBeNull()
  })

  test("is null when Kith can't be reached", async () => {
    const down = kithClient({
      fetch: async () => {
        throw new TypeError('Network connection lost.')
      }
    })
    expect(await managedTable(down, 'c1')).toBeNull()
  })

  test("still throws a bad request: that is the site's bug", async () => {
    const refused = kith({
      '/campaigns/c1': [400, { error: { code: 'invalid', message: 'Bad id.' } }],
      '/campaigns/c1/sessions': [200, { upcoming: [], past: [] }]
    })
    await expect(managedTable(refused, 'c1')).rejects.toThrow('Bad id.')
  })

  test('throws a bad request even when the other read failed first', async () => {
    const refused = kith({
      '/campaigns/c1': [400, { error: { code: 'invalid', message: 'Bad id.' } }]
    })
    await expect(managedTable(refused, 'c1')).rejects.toThrow('Bad id.')
  })

  test('throws an answer not in the shape the contract promises', async () => {
    const drifted = kith({
      '/campaigns/c1': [200, { id: 'c1' }],
      '/campaigns/c1/sessions': [200, { upcoming: [], past: [] }]
    })
    await expect(managedTable(drifted, 'c1')).rejects.toThrow(TypeError)
  })
})
