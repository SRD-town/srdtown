import { describe, expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  precacheFiles,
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

/** A kept answer as a cache gives it back: a copy, still `basic` as a browser keeps it. */
const copy = (response: Response | undefined): Response | undefined => {
  if (!response) return undefined
  const clone = response.clone() as Response
  Object.defineProperty(clone, 'type', { value: response.type })
  return clone
}

/** Run the built `/sw.js` in a fake scope; returns its events and caches. */
function boot(
  files: Record<string, () => Response>,
  overrides: Partial<WorkerConfig> = {},
  windows: string[] = []
) {
  const net = network(files)
  const skipped = { count: 0 }
  const stores = new Map<string, Map<string, Response>>()
  const listeners = new Map<string, Listener>()
  const scope = {
    location: { origin: ORIGIN },
    caches: {
      open: async (name: string) => {
        const store = stores.get(name) ?? new Map<string, Response>()
        stores.set(name, store)
        return {
          match: async (key: string) => copy(store.get(key)),
          put: async (key: string, response: Response) => {
            store.delete(key)
            store.set(key, response)
          },
          delete: async (key: string) => store.delete(key),
          keys: async () => [...store.keys()].map(url => ({ url }))
        }
      },
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
      match: async (key: string) => {
        for (const store of stores.values()) {
          const hit = store.get(key)
          if (hit) return copy(hit)
        }
        return undefined
      }
    },
    fetch: net.fetchImpl,
    clients: {
      claim: async () => undefined,
      // A window's id is its path, unless the path is open twice (`/build/#2`).
      matchAll: async () => windows.map(id => ({ id, url: `${ORIGIN}${id.replace(/#.*/, '')}` }))
    },
    skipWaiting: async () => {
      skipped.count += 1
    },
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener)
  }
  const source = serviceWorkerSource({
    site: 'Lantern Hollow',
    config: { ...config, ...overrides },
    strategyFor
  })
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
  const warm = async (data: unknown, from?: string) => {
    const work: Promise<unknown>[] = []
    listeners.get('message')?.({
      data,
      source: from === undefined ? null : { id: from },
      waitUntil: (p: Promise<unknown>) => work.push(p)
    })
    await Promise.all(work)
  }
  return { net, stores, lifecycle, request, warm, source, skipped }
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
    expect(() =>
      serviceWorkerSource({ site: 'x', config: { ...config, appShell: '/app/' }, strategyFor })
    ).toThrow('one of config.shell')
    for (const assets of ['/', 'assets/', '/assets'])
      expect(() =>
        serviceWorkerSource({ site: 'x', config: { ...config, assets }, strategyFor })
      ).toThrow('folder path')
  })
})

describe('precacheFiles', () => {
  test('lists the hashed scripts, styles and Latin fonts of a built site, as site paths', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'sw-'))
    try {
      await mkdir(join(dir, '_astro', 'deep'), { recursive: true })
      for (const file of [
        '_astro/app.1a.js',
        '_astro/deep/chunk.2b.js',
        '_astro/site.3c.css',
        '_astro/font-latin-400.4d.woff2',
        '_astro/font-cyrillic-400.6f.woff2',
        '_astro/photo.5e.png',
        'sw.js',
        'index.html'
      ])
        await writeFile(join(dir, file), '')
      expect(await precacheFiles(dir)).toEqual([
        '/_astro/app.1a.js',
        '/_astro/deep/chunk.2b.js',
        '/_astro/font-latin-400.4d.woff2',
        '/_astro/site.3c.css'
      ])
      await expect(precacheFiles(dir, { assets: '/nowhere/' })).rejects.toThrow(
        'no /nowhere/ folder'
      )
      // A folder there but holding nothing to list is an empty build: nothing listed.
      await mkdir(join(dir, 'empty'))
      expect(await precacheFiles(dir, { assets: '/empty/' })).toEqual([])
      // An exclude that leaves nothing is the site's choice, not a wrong folder.
      expect(await precacheFiles(dir, { exclude: /./ })).toEqual([])
      await expect(precacheFiles(dir, { assets: 'assets' })).rejects.toThrow('folder path')
      // The default folder may be missing: a build with no scripts and inlined CSS has none.
      expect(await precacheFiles(join(dir, 'empty'))).toEqual([])
      expect(await precacheFiles(`${dir}/`, { exclude: /deep\// })).toEqual([
        '/_astro/app.1a.js',
        '/_astro/font-latin-400.4d.woff2',
        '/_astro/site.3c.css'
      ])
    } finally {
      await rm(dir, { recursive: true })
    }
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

  test('appShell: every app is booted by one page, from the network or this build’s copy', async () => {
    const { net, stores, lifecycle, request, warm } = boot(site(), {
      apps: ['/build', '/campaigns'],
      appShell: '/build/'
    })
    await lifecycle('install')
    // From the network, with no time limit and nothing kept from it.
    net.state.hang.add('/campaigns/7/')
    const slow = request('/campaigns/7/')
    await new Promise(resolve => setTimeout(resolve, 120))
    expect(net.state.hits).toContain('/campaigns/7/')
    expect(await Promise.race([slow, Promise.resolve('waiting')])).toBe('waiting')
    net.state.hang.delete('/campaigns/7/')
    expect((await request('/campaigns/7/'))?.status).toBe(404)
    await warm({ type: 'warm', page: '/build/c/1/', urls: [] })
    expect(stores.get('lh-pages-v1')?.size ?? 0).toBe(0)
    // Offline: the one shell, for any app's address.
    net.state.offline = true
    expect(await (await request('/campaigns/7/'))?.text()).toContain('builder')
    expect(await (await request('/build/c/1/'))?.text()).toContain('builder')
    expect(await (await request('/never-seen/'))?.text()).toContain('offline')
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

  test('precache: every listed file is kept at install, even one no page names', async () => {
    const lazy = () => new Response('lazy', { headers: { 'Content-Type': 'text/javascript' } })
    const { net, stores, lifecycle, request } = boot(
      { ...site(), '/_astro/lazy.9z.js': lazy },
      { precache: ['/_astro/lazy.9z.js'] }
    )
    await lifecycle('install')
    expect(stores.get('lh-precache-20261215')?.has(`${ORIGIN}/_astro/lazy.9z.js`)).toBe(true)
    net.state.offline = true
    expect(await (await request('/_astro/lazy.9z.js', 'no-cors'))?.text()).toBe('lazy')
  })

  test('precache: kept past maxAssets, and never trimmed for other files', async () => {
    const js = (body: string) => () =>
      new Response(body, { headers: { 'Content-Type': 'text/javascript' } })
    const files: Record<string, () => Response> = { ...site() }
    const precache: string[] = []
    for (let i = 0; i < 12; i += 1) {
      files[`/_astro/p${i}.js`] = js(`p${i}`)
      precache.push(`/_astro/p${i}.js`)
    }
    for (let i = 0; i < 15; i += 1) files[`/_astro/r${i}.js`] = js(`r${i}`)
    const { stores, lifecycle, request } = boot(files, { precache })
    await lifecycle('install')
    await lifecycle('activate')
    for (let i = 0; i < 15; i += 1) await request(`/_astro/r${i}.js`, 'no-cors')
    expect([...(stores.get('lh-precache-20261215')?.keys() ?? [])].length).toBe(12)
    // maxAssets (10) bounds the rest: the first runtime files are gone.
    const kept = [...(stores.get('lh-assets-v1')?.keys() ?? [])]
    expect(kept.length).toBe(10)
    expect(kept).toContain(`${ORIGIN}/_astro/r14.js`)
    expect(kept).not.toContain(`${ORIGIN}/_astro/r0.js`)
  })

  test('precache: follows what a listed stylesheet names; an older build’s precache goes on activate', async () => {
    const { net, stores, lifecycle, request } = boot(
      {
        ...site(),
        '/_astro/app.1a.css': () =>
          new Response('a{background:url(/_astro/bg.2b.svg)}', {
            headers: { 'Content-Type': 'text/css' }
          }),
        '/_astro/bg.2b.svg': () => new Response('<svg/>')
      },
      { precache: ['/_astro/app.1a.css'] }
    )
    const basic = (body: string) => {
      const response = new Response(body, { headers: { 'Content-Type': 'text/css' } })
      Object.defineProperty(response, 'type', { value: 'basic' })
      return response
    }
    stores.set(
      'lh-precache-old',
      new Map([
        [`${ORIGIN}/_astro/old.js`, new Response('old')],
        [`${ORIGIN}/_astro/app.1a.css`, basic('a{background:url(/_astro/bg.2b.svg)}')]
      ])
    )
    await lifecycle('install')
    expect(stores.get('lh-assets-v1')?.has(`${ORIGIN}/_astro/bg.2b.svg`)).toBe(true)
    // Unchanged across the deploy: copied from the old build's precache, not fetched.
    expect(net.state.hits).not.toContain('/_astro/app.1a.css')
    await lifecycle('activate')
    expect(stores.has('lh-precache-old')).toBe(false)
    // A precached file a page loads is also kept with the hashed files, for after the next deploy.
    await request('/_astro/app.1a.css', 'no-cors')
    expect(stores.get('lh-assets-v1')?.has(`${ORIGIN}/_astro/app.1a.css`)).toBe(true)
    expect(stores.has('lh-precache-20261215')).toBe(true)
  })

  test('precache: an install whose precache was deleted meanwhile fails, to be retried', async () => {
    const { stores, lifecycle } = boot(
      {
        ...site(),
        '/_astro/a.1.js': () => {
          // An older build's worker activates mid-install and deletes every other precache.
          queueMicrotask(() => stores.delete('lh-precache-20261215'))
          return new Response('a', { headers: { 'Content-Type': 'text/javascript' } })
        }
      },
      { precache: ['/_astro/a.1.js'] }
    )
    await expect(lifecycle('install')).rejects.toThrow('deleted while installing')
  })

  test('precache: a listed file the shell’s pages name is also kept with the hashed files', async () => {
    const { net, stores, lifecycle } = boot(site(), { precache: ['/_astro/site.abc.css'] })
    await lifecycle('install')
    expect(stores.get('lh-precache-20261215')?.has(`${ORIGIN}/_astro/site.abc.css`)).toBe(true)
    expect(stores.get('lh-assets-v1')?.has(`${ORIGIN}/_astro/site.abc.css`)).toBe(true)
    // Fetched once, for the precache; the kept copy is taken from it.
    expect(net.state.hits.filter(path => path === '/_astro/site.abc.css').length).toBe(1)
  })

  test('activate leaves alone the caches of a build that began installing after it', async () => {
    const { stores, lifecycle } = boot(site())
    await lifecycle('install')
    stores.set('lh-shell-older', new Map())
    // A newer build starts installing (notes itself first), then this older one activates.
    await new Promise(resolve => setTimeout(resolve, 5))
    stores.get('lh-builds')?.set(`${ORIGIN}/__builds/newer`, new Response(`${Date.now()}`))
    stores.set('lh-shell-newer', new Map())
    stores.set('lh-precache-newer', new Map())
    await lifecycle('activate')
    expect(stores.has('lh-shell-older')).toBe(false)
    expect(stores.has('lh-shell-newer')).toBe(true)
    expect(stores.has('lh-precache-newer')).toBe(true)
  })

  test('an install whose shell was deleted meanwhile fails, to be retried', async () => {
    const { stores, lifecycle } = boot({
      ...site(),
      '/build/': () => {
        queueMicrotask(() => stores.delete('lh-shell-20261215'))
        return new Response(html('builder'), { headers: { 'Content-Type': 'text/html' } })
      }
    })
    await expect(lifecycle('install')).rejects.toThrow('deleted while installing')
  })

  test('assets: a site whose hashed files are elsewhere has them followed there', async () => {
    const { stores, lifecycle } = boot(
      {
        ...site(),
        '/': () =>
          new Response('<script type="module" src="/assets/app-1a.js"></script>', {
            headers: { 'Content-Type': 'text/html' }
          }),
        '/assets/app-1a.js': () =>
          new Response('import("./chunk-2b.js");import("/assets/deep/x-3c.js")', {
            headers: { 'Content-Type': 'text/javascript' }
          }),
        '/assets/chunk-2b.js': () => new Response(''),
        '/assets/deep/x-3c.js': () =>
          new Response('import("../up-4d.js");import("../../outside-5e.js")', {
            headers: { 'Content-Type': 'text/javascript' }
          }),
        '/assets/up-4d.js': () => new Response(''),
        '/outside-5e.js': () => new Response('')
      },
      { assets: '/assets/' }
    )
    await lifecycle('install')
    expect([...(stores.get('lh-assets-v1')?.keys() ?? [])].sort()).toEqual([
      `${ORIGIN}/assets/app-1a.js`,
      `${ORIGIN}/assets/chunk-2b.js`,
      `${ORIGIN}/assets/deep/x-3c.js`,
      `${ORIGIN}/assets/up-4d.js`
    ])
  })

  test('precache: one missing file fails the install', async () => {
    const many = Array.from({ length: 20 }, (_, i) => `/_astro/gone${i}.js`)
    const { net, stores, lifecycle, skipped } = boot(site(), { precache: many })
    await expect(lifecycle('install')).rejects.toThrow('precache /_astro/gone')
    expect(skipped.count).toBe(0)
    expect(stores.has('lh-precache-20261215')).toBe(false)
    // The runners stop at the first failure: no more than one file each.
    expect(
      net.state.hits.filter(path => path.startsWith('/_astro/gone')).length
    ).toBeLessThanOrEqual(6)
  })

  test('holdWhile: waits while an app tab is open, until a page says go', async () => {
    const held = boot(site(), { holdWhile: ['/build/'] }, ['/rules/', '/build/c/1/'])
    await held.lifecycle('install')
    expect(held.skipped.count).toBe(0)
    // Another page can't release it while the app is open; the app's own page can.
    await held.warm({ type: 'skip-waiting' }, '/rules/')
    expect(held.skipped.count).toBe(0)
    await held.warm({ type: 'skip-waiting' }, '/build/c/1/')
    expect(held.skipped.count).toBe(1)
  })

  test('holdWhile: an app tab reloading lets it go, though its next page is already open', async () => {
    const held = boot(site(), { holdWhile: ['/build/'] }, ['/build/c/1/', '/build/c/1/#next'])
    await held.lifecycle('install')
    await held.warm({ type: 'skip-waiting' }, '/build/c/1/')
    expect(held.skipped.count).toBe(1)
  })

  test('holdWhile: any page releases it once the app tab has closed', async () => {
    const windows = ['/rules/', '/build/c/1/']
    const held = boot(site(), { holdWhile: ['/build/'] }, windows)
    await held.lifecycle('install')
    windows.pop()
    await held.warm({ type: 'skip-waiting' }, '/rules/')
    expect(held.skipped.count).toBe(1)
  })

  test('holdWhile: takes over at once with no app tab open', async () => {
    const free = boot(site(), { holdWhile: ['/build/'] }, ['/rules/', '/buildings/'])
    await free.lifecycle('install')
    expect(free.skipped.count).toBe(1)
    const plain = boot(site(), {}, ['/build/'])
    await plain.lifecycle('install')
    expect(plain.skipped.count).toBe(1)
  })
})
