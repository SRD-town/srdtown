import { describe, expect, test } from 'bun:test'
import type { ActivitySdk, SdkUser } from '../src/activity/browser'
import {
  activityLinkTarget,
  createActivityStore,
  inActivityFrame,
  launchOf,
  layoutModeOf,
  mapActivityUrls,
  personOf,
  startActivity
} from '../src/activity/browser'

describe('the frame', () => {
  test('a launch needs both ids', () => {
    expect(launchOf('?frame_id=f&instance_id=i')).toEqual({ frameId: 'f', instanceId: 'i' })
    expect(launchOf('?frame_id=f')).toBeNull()
  })

  test('is a discordsays.com host', () => {
    expect(inActivityFrame('1.discordsays.com')).toBe(true)
    expect(inActivityFrame('example.town')).toBe(false)
  })

  test('layout codes', () => {
    expect([0, 1, 2, 9].map(layoutModeOf)).toEqual(['focused', 'pip', 'grid', 'focused'])
  })

  test("a person's name and face", () => {
    expect(personOf({ id: '1', username: 'rae', global_name: 'Rae', avatar: 'h' })).toEqual({
      id: '1',
      name: 'Rae',
      avatarUrl: 'https://cdn.discordapp.com/avatars/1/h.png?size=64'
    })
    expect(personOf({ id: String(6n << 22n), username: 'rae', nickname: 'R' }).avatarUrl).toBe(
      'https://cdn.discordapp.com/embed/avatars/0.png'
    )
  })

  test('maps only in the frame, and never the root', async () => {
    const calls: unknown[] = []
    const load = async () => (m: unknown) => void calls.push(m)
    const mappings = [
      { prefix: '/', target: 'example.town' },
      { prefix: '/art', target: 'assets.example.town' }
    ]
    expect(await mapActivityUrls('example.town', mappings, load)).toBe(false)
    expect(await mapActivityUrls('1.discordsays.com', mappings, load)).toBe(true)
    expect(calls).toEqual([[{ prefix: '/art', target: 'assets.example.town' }]])
  })

  test('links: a route, a page made absolute on the site, another site, neither', () => {
    const frame = 'https://1.discordsays.com'
    const isRoute = (p: string) => p.startsWith('/build/')
    const at = (href: string) => activityLinkTarget(href, frame, 'https://example.town', isRoute)
    expect(at('/build/x?y#z')).toEqual({ kind: 'route', path: '/build/x?y#z' })
    expect(at('/rules/')).toEqual({ kind: 'outside', url: 'https://example.town/rules/' })
    expect(at('https://other.town/a')).toEqual({ kind: 'outside', url: 'https://other.town/a' })
    expect(at('mailto:a@b.c')).toBeNull()
    expect(at('https://example.town/build/y')).toEqual({ kind: 'route', path: '/build/y' })
    expect(activityLinkTarget('/rules/', frame, 'https://example.town/', isRoute)).toEqual({
      kind: 'outside',
      url: 'https://example.town/rules/'
    })
  })
})

describe('the store', () => {
  test('starts, updates and stops, telling its listeners', () => {
    const store = createActivityStore()
    let told = 0
    const off = store.subscribe(() => told++)
    store.update({ layout: 'pip' })
    expect(store.get()).toBeNull()
    const me = { id: '1', name: 'Rae', avatarUrl: 'a' }
    store.start({ me, people: [me], layout: 'focused', openOutside: () => {} })
    store.update({ layout: 'grid' })
    expect(store.get()?.layout).toBe('grid')
    store.stop()
    off()
    store.start({ me, people: [me], layout: 'focused', openOutside: () => {} })
    expect(told).toBe(3)
  })
})

/** A stand-in SDK that records what it was asked. */
function standIn(): {
  sdk: ActivitySdk
  asked: string[]
  emit: (event: string, data: unknown) => void
} {
  const asked: string[] = []
  const listeners = new Map<string, (data: never) => void>()
  const user: SdkUser = { id: '1', username: 'rae' }
  const sdk: ActivitySdk = {
    channelId: 'c1',
    instanceId: 'i1',
    ready: async () => void asked.push('ready'),
    commands: {
      authorize: async () => {
        asked.push('authorize')
        return { code: 'code' }
      },
      authenticate: async ({ access_token }) => {
        asked.push(`authenticate ${access_token}`)
        return { user }
      },
      openExternalLink: async ({ url }) => asked.push(`open ${url}`),
      getActivityInstanceConnectedParticipants: async () => ({
        participants: [user, { id: '2', username: 'kit' }]
      })
    },
    subscribe: async (event, listener) => listeners.set(event, listener),
    unsubscribe: async event => listeners.delete(event)
  }
  return { sdk, asked, emit: (event, data) => listeners.get(event)?.(data as never) }
}

const WORDS = { unset: 'unset', refused: 'refused', wentWrong: 'wrong' }

const worker = (post: Response): typeof fetch =>
  (async (_: unknown, init?: RequestInit) =>
    init?.method === 'POST'
      ? post
      : Response.json({ clientId: '1442878052823470172' })) as typeof fetch

const settle = () => new Promise(resolve => setTimeout(resolve, 0))

describe('startActivity', () => {
  test('signs in, then keeps the store current', async () => {
    const store = createActivityStore()
    const { sdk, asked, emit } = standIn()
    startActivity({
      store,
      loadSdk: async () => sdk,
      words: WORDS,
      onStopped: () => {},
      fetcher: worker(Response.json({ accessToken: 't' }))
    })
    await settle()
    expect(asked).toEqual(['ready', 'authorize', 'authenticate t'])
    const state = store.get()
    expect(state?.me.name).toBe('rae')
    expect(state?.channelId).toBe('c1')
    expect(state?.people.map(p => p.name)).toEqual(['rae', 'kit'])
    emit('ACTIVITY_LAYOUT_MODE_UPDATE', { layout_mode: 1 })
    expect(store.get()?.layout).toBe('pip')
    state?.openOutside('https://example.town/')
    await settle()
    expect(asked.at(-1)).toBe('open https://example.town/')
  })

  test("stops with the site's words when the Worker refuses", async () => {
    const reasons: string[] = []
    startActivity({
      store: createActivityStore(),
      loadSdk: async () => standIn().sdk,
      words: WORDS,
      onStopped: r => reasons.push(r),
      report: () => {},
      fetcher: worker(new Response(null, { status: 403 }))
    })
    await settle()
    expect(reasons).toEqual(['refused'])
  })

  test('stops as unset when the Worker has no Discord application', async () => {
    const reasons: string[] = []
    startActivity({
      store: createActivityStore(),
      loadSdk: async () => standIn().sdk,
      words: WORDS,
      onStopped: r => reasons.push(r),
      fetcher: (async (_: unknown) => new Response(null, { status: 503 })) as typeof fetch
    })
    await settle()
    expect(reasons).toEqual(['unset'])
  })

  test("reads a Worker that answers its HTML shell as unset, and hides an SDK's own error", async () => {
    const reasons: string[] = []
    startActivity({
      store: createActivityStore(),
      loadSdk: async () => standIn().sdk,
      words: WORDS,
      onStopped: r => reasons.push(r),
      fetcher: (async (_: unknown) => new Response('<html>')) as typeof fetch
    })
    startActivity({
      store: createActivityStore(),
      loadSdk: async () => {
        throw new Error('RPC_CLOSED 4006')
      },
      words: WORDS,
      onStopped: r => reasons.push(r),
      report: () => {},
      fetcher: worker(Response.json({ accessToken: 't' }))
    })
    await settle()
    expect(reasons.sort()).toEqual(['unset', 'wrong'])
  })

  test('starts nothing when cleaned up during the sign-in', async () => {
    const store = createActivityStore()
    const { sdk, asked } = standIn()
    const stop = startActivity({
      store,
      loadSdk: async () => sdk,
      words: WORDS,
      onStopped: () => {},
      fetcher: worker(Response.json({ accessToken: 't' }))
    })
    await Promise.resolve()
    await Promise.resolve()
    stop()
    await settle()
    expect(store.get()).toBeNull()
    expect(asked.filter(a => a.startsWith('open'))).toEqual([])
  })

  test('runs on when the faces cannot be read', async () => {
    const store = createActivityStore()
    const { sdk } = standIn()
    sdk.commands.getActivityInstanceConnectedParticipants = async () => {
      throw new Error('timeout')
    }
    const reasons: string[] = []
    startActivity({
      store,
      loadSdk: async () => sdk,
      words: WORDS,
      onStopped: r => reasons.push(r),
      report: () => {},
      fetcher: worker(Response.json({ accessToken: 't' }))
    })
    await settle()
    expect(reasons).toEqual([])
    expect(store.get()?.me.name).toBe('rae')
  })
})
