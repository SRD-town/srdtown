import { describe, expect, test } from 'bun:test'
import {
  type RoutedRequest,
  type Strategy,
  serviceWorkerSource,
  type WorkerConfig
} from '@kithtown/astro/sw'

// The worker is tested as the browser gets it: the built `/sw.js` text, run
// against a fake scope, so anything it reached for outside itself would fail here.

const ORIGIN = 'https://lantern.example'

const config: WorkerConfig = {
  prefix: 'lh',
  version: '20261215',
  shell: ['/', '/offline/', '/build/'],
  offline: '/offline/',
  apps: ['/build/'],
  maxPages: 3,
  maxAssets: 10,
  maxData: 10,
  pageTimeout: 50,
  installTimeout: 1000
}

/** The routing a site writes: self-contained. */
function strategyFor(request: RoutedRequest, origin: string): Strategy {
  if (request.method !== 'GET') return 'bypass'
  const url = new URL(request.url)
  if (url.origin !== origin || url.pathname.startsWith('/auth/')) return 'bypass'
  if (url.pathname.startsWith('/_astro/')) return 'immutable'
  if (url.pathname.endsWith('.json')) return 'refresh'
  return request.mode === 'navigate' ? 'page' : 'bypass'
}

const html = (body: string) =>
  `<!doctype html><link rel="stylesheet" href="/_astro/site.abc.css">${body}`

/** A fake network: a path's answer, or a failure when offline. */
function network(files: Record<string, () => Response>) {
  const state = { offline: false, hang: new Set<string>(), hits: [] as string[] }
  const fetchImpl = async (input: string | Request) => {
    const url = new URL(typeof input === 'string' ? input : input.url)
    state.hits.push(url.pathname)
    if (state.offline) throw new TypeError('offline')
    // Lie-fi: the server never answers.
    if (state.hang.has(url.pathname)) return new Promise<Response>(() => undefined)
    const file = files[url.pathname]
    const response = file ? file() : new Response('missing', { status: 404 })
    // A real same-origin answer is `basic`; a constructed one says `default`.
    Object.defineProperty(response, 'type', { value: 'basic' })
    return response
  }
  return { state, fetchImpl }
}

type Listener = (event: unknown) => void

/** Run the built `/sw.js` in a fake scope; returns its events and caches. */
function boot(files: Record<string, () => Response>) {
  const net = network(files)
  const stores = new Map<string, Map<string, Response>>()
  const listeners = new Map<string, Listener>()
  const scope = {
    location: { origin: ORIGIN },
    caches: {
      open: async (name: string) => {
        const store = stores.get(name) ?? new Map<string, Response>()
        stores.set(name, store)
        return {
          match: async (key: string) => store.get(key)?.clone(),
          put: async (key: string, response: Response) => {
            store.delete(key)
            store.set(key, response)
          },
          delete: async (key: string) => store.delete(key),
          keys: async () => [...store.keys()].map(url => ({ url }))
        }
      },
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name)
    },
    fetch: net.fetchImpl,
    clients: { claim: async () => undefined },
    skipWaiting: async () => undefined,
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener)
  }
  const source = serviceWorkerSource({ site: 'Lantern Hollow', config, strategyFor })
  new Function('self', source)(scope)

  const lifecycle = async (type: 'install' | 'activate') => {
    const work: Promise<unknown>[] = []
    listeners.get(type)?.({ waitUntil: (p: Promise<unknown>) => work.push(p) })
    await Promise.all(work)
  }
  const request = async (path: string, mode = 'navigate'): Promise<Response | undefined> => {
    const work: Promise<unknown>[] = []
    let answer: Promise<Response> | undefined
    listeners.get('fetch')?.({
      // What the worker reads of a request; Node's Request refuses `navigate`.
      request: { url: `${ORIGIN}${path}`, method: 'GET', mode, headers: new Headers() },
      respondWith: (p: Promise<Response>) => {
        answer = p
      },
      waitUntil: (p: Promise<unknown>) => work.push(p)
    })
    const response = await answer
    // Background work, waited for, but never past a stalled server's request.
    await Promise.race([Promise.all(work), new Promise(resolve => setTimeout(resolve, 200))])
    return response
  }
  const warm = async (data: unknown) => {
    const work: Promise<unknown>[] = []
    listeners.get('message')?.({ data, waitUntil: (p: Promise<unknown>) => work.push(p) })
    await Promise.all(work)
  }
  return { net, stores, lifecycle, request, warm, source }
}

const site = () => ({
  '/': () => new Response(html('home'), { headers: { 'Content-Type': 'text/html' } }),
  '/offline/': () => new Response(html('offline'), { headers: { 'Content-Type': 'text/html' } }),
  '/build/': () => new Response(html('builder'), { headers: { 'Content-Type': 'text/html' } }),
  '/rules/': () => new Response(html('rules'), { headers: { 'Content-Type': 'text/html' } }),
  '/_astro/site.abc.css': () => new Response('body{}', { headers: { 'Content-Type': 'text/css' } }),
  '/data.json': () => Response.json({ n: 1 })
})

describe('serviceWorkerSource', () => {
  test('is one script, the site named, the build its version', () => {
    const { source } = boot(site())
    expect(source.split('\n')[0]).toBe(
      '// Lantern Hollow service worker, build 20261215. Source: @kithtown/astro/sw.'
    )
    expect(() => new Function('self', source)).not.toThrow()
  })

  test('refuses routing that would not parse in the worker, and a prefix with a dash', () => {
    const routes = {
      strategyFor(_r: RoutedRequest, _o: string): Strategy {
        return 'bypass'
      }
    }
    expect(() =>
      serviceWorkerSource({ site: 'x', config, strategyFor: routes.strategyFor })
    ).toThrow('plain, self-contained function')
    expect(() =>
      serviceWorkerSource({ site: 'x', config, strategyFor: strategyFor.bind(null) })
    ).toThrow('plain, self-contained function')
    expect(() =>
      serviceWorkerSource({ site: 'x', config: { ...config, prefix: 'l-h' }, strategyFor })
    ).toThrow('letters and digits')
  })
})

describe('the worker', () => {
  test('installs the shell and the hashed files its pages name', async () => {
    const { stores, lifecycle } = boot(site())
    await lifecycle('install')
    expect([...(stores.get('lh-shell-20261215')?.keys() ?? [])].sort()).toEqual([
      `${ORIGIN}/`,
      `${ORIGIN}/build/`,
      `${ORIGIN}/offline/`
    ])
    expect([...(stores.get('lh-assets-v1')?.keys() ?? [])]).toEqual([
      `${ORIGIN}/_astro/site.abc.css`
    ])
  })

  test('activate deletes its own old caches and never another site’s', async () => {
    const { stores, lifecycle } = boot(site())
    stores.set('lh-shell-old', new Map())
    stores.set('lh-pages-v0', new Map())
    stores.set('lh-shell-2026-12-01', new Map())
    stores.set('other-pages-v1', new Map())
    stores.set('lh-beta-pages-v1', new Map())
    await lifecycle('activate')
    expect(stores.has('lh-shell-old')).toBe(false)
    expect(stores.has('lh-pages-v0')).toBe(false)
    expect(stores.has('lh-shell-2026-12-01')).toBe(false)
    expect(stores.has('other-pages-v1')).toBe(true)
    expect(stores.has('lh-beta-pages-v1')).toBe(true)
  })

  test('pages: the network first; offline, the page as seen, an app’s page, then the offline page', async () => {
    const { net, lifecycle, request } = boot(site())
    await lifecycle('install')
    expect(await (await request('/rules/'))?.text()).toContain('rules')
    net.state.offline = true
    expect(await (await request('/rules/'))?.text()).toContain('rules')
    expect(await (await request('/build/c/123/'))?.text()).toContain('builder')
    expect(await (await request('/never-seen/'))?.text()).toContain('offline')
  })

  test('hashed files: the cache first', async () => {
    const { net, lifecycle, request } = boot(site())
    await lifecycle('install')
    net.state.hits = []
    expect(await (await request('/_astro/site.abc.css', 'no-cors'))?.text()).toBe('body{}')
    expect(net.state.hits).toEqual([])
  })

  test('data: the kept copy now, a fresh one for next time', async () => {
    let n = 0
    const { lifecycle, request } = boot({
      ...site(),
      '/data.json': () => {
        n += 1
        return Response.json({ n })
      }
    })
    await lifecycle('install')
    expect(await (await request('/data.json', 'cors'))?.json()).toEqual({ n: 1 })
    expect(await (await request('/data.json', 'cors'))?.json()).toEqual({ n: 1 })
    expect(await (await request('/data.json', 'cors'))?.json()).toEqual({ n: 2 })
  })

  test('a stalled connection gets the app’s page for an address never opened', async () => {
    const { net, lifecycle, request } = boot(site())
    await lifecycle('install')
    net.state.hang.add('/build/c/9/')
    expect(await (await request('/build/c/9/'))?.text()).toContain('builder')
  })

  test('an app root claims only its own addresses', async () => {
    const { net, lifecycle, request } = boot(site())
    await lifecycle('install')
    net.state.offline = true
    expect(await (await request('/buildings/'))?.text()).toContain('offline')
  })

  test('warm keeps the page that registered the worker, relative addresses too', async () => {
    const { stores, warm } = boot(site())
    await warm({ type: 'warm', page: '/rules/', urls: ['/_astro/site.abc.css', 'not a url ::'] })
    expect([...(stores.get('lh-pages-v1')?.keys() ?? [])]).toEqual([`${ORIGIN}/rules/`])
    expect([...(stores.get('lh-assets-v1')?.keys() ?? [])]).toEqual([
      `${ORIGIN}/_astro/site.abc.css`
    ])
  })

  test('what the site bypasses is left to the browser', async () => {
    const { request } = boot(site())
    expect(await request('/auth/sign-in/')).toBeUndefined()
  })
})
