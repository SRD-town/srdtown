/**
 * A site's service worker, as one function that {@link serviceWorkerSource}
 * writes into `/sw.js` (Duality Town's, made general). Pages from the network
 * first; offline, the page as last seen, then the site's offline page. Hashed
 * files (`/_astro/`) from the cache first; data files from the cache, refreshed
 * behind it. What a request gets is the site's own `strategyFor`.
 *
 * It is stringified, so it must stay self-contained: no imports, and nothing
 * from this module's scope but types. Everything it touches comes in as an
 * argument, which is also how the tests run it against a fake scope.
 *
 * Why a deploy is never hidden by it:
 * - Pages are fetched from the network first; a cached page is only ever the
 *   answer when the network fails or stalls. So the worker can't hold anyone on old HTML.
 * - The shell (`config.shell`) is fetched again by every build's worker, into
 *   a cache named for that build; earlier builds' shells are deleted on activate.
 * - Pages opened, hashed files and data are kept across builds in caches of
 *   their own, so a page seen last week still opens offline after a deploy,
 *   with the hashed files it names. They are bounded by count, oldest out first.
 */

/**
 * What the worker does with a request:
 * - `bypass`: nothing; the browser makes it as if there were no worker.
 * - `page`: an HTML navigation. The network first; offline, the copy last seen, then the offline page.
 * - `immutable`: a file whose name carries its hash (`/_astro/`). The cache first.
 * - `refresh`: the cached copy at once, replaced from the network in the background.
 */
export type Strategy = 'bypass' | 'page' | 'immutable' | 'refresh'

/** A request as `strategyFor` sees it. */
export interface RoutedRequest {
  url: string
  method: string
  /** `Request.mode`: `navigate` for a page load. */
  mode?: string | undefined
}

/**
 * A site's routing: a self-contained function (no imports, nothing from its
 * module's scope), since it is written into the worker as source.
 */
export type StrategyFor = (request: RoutedRequest, origin: string) => Strategy

export interface WorkerConfig {
  /**
   * The prefix of every cache the worker keeps (`dt`): letters and digits.
   * Only this prefix's own kinds of cache are ever deleted.
   */
  prefix: string
  /** The build this worker belongs to; names the shell cache. */
  version: string
  /** Paths fetched on install. Every one must answer, or the install fails and is retried. */
  shell: string[]
  /** The page shown for a navigation that has neither network nor cache. In `shell`. */
  offline: string
  /**
   * Apps that are one page each (`/build/`): offline, any address under one
   * is answered by that page, if kept. In `shell`, to open offline from the first visit.
   */
  apps: string[]
  /** Most pages, hashed files and data files kept from visits. */
  maxPages: number
  maxAssets: number
  maxData: number
  /** How long (ms) a page seen before waits for the network before its saved copy is shown. */
  pageTimeout: number
  /** How long (ms) one request may take while the worker installs. */
  installTimeout: number
}

interface CacheLike {
  match(key: string): Promise<Response | undefined>
  put(key: string, response: Response): Promise<void>
  delete(key: string): Promise<boolean>
  keys(): Promise<readonly { url: string }[]>
}

interface LifecycleEvent {
  waitUntil(work: Promise<unknown>): void
}

interface FetchLike extends LifecycleEvent {
  request: Request
  respondWith(response: Promise<Response>): void
}

interface MessageLike extends LifecycleEvent {
  data: unknown
}

/** The parts of `ServiceWorkerGlobalScope` the worker uses. */
export interface WorkerScope {
  location: { origin: string }
  caches: {
    open(name: string): Promise<CacheLike>
    keys(): Promise<string[]>
    delete(name: string): Promise<boolean>
  }
  fetch(input: string | Request, init?: RequestInit): Promise<Response>
  clients: { claim(): Promise<void> }
  skipWaiting(): Promise<void>
  addEventListener(type: 'install' | 'activate', listener: (event: LifecycleEvent) => void): void
  addEventListener(type: 'fetch', listener: (event: FetchLike) => void): void
  addEventListener(type: 'message', listener: (event: MessageLike) => void): void
}

/** The worker: wires `sw`'s events. Written into `/sw.js` by {@link serviceWorkerSource}. */
export function serviceWorker(
  sw: WorkerScope,
  config: WorkerConfig,
  strategyFor: StrategyFor
): void {
  const origin = sw.location.origin
  const SHELL = `${config.prefix}-shell-${config.version}`
  const PAGES = `${config.prefix}-pages-v1`
  const ASSETS = `${config.prefix}-assets-v1`
  const DATA = `${config.prefix}-data-v1`
  const inShell = new Set(config.shell)

  /** The cache a response belongs in, and the most it may hold (0: no limit). */
  const home = (strategy: Strategy, path: string): [name: string, max: number] => {
    if (inShell.has(path)) return [SHELL, 0]
    if (strategy === 'page') return [PAGES, config.maxPages]
    if (strategy === 'immutable') return [ASSETS, config.maxAssets]
    return [DATA, config.maxData]
  }

  /**
   * A page is kept under its path alone: the HTML is static, so `?utm=…` is the same page.
   * Data keeps its query. Both are absolute, as the Cache API requires.
   */
  const keyOf = (strategy: Strategy, url: URL) =>
    strategy === 'page' ? url.origin + url.pathname : url.origin + url.pathname + url.search

  /** Only a whole, same-origin, successful answer is kept; never one the server marks private. */
  const storable = (response: Response, strategy: Strategy) =>
    response.ok &&
    response.type === 'basic' &&
    !response.redirected &&
    !/no-store|private/i.test(response.headers.get('Cache-Control') ?? '') &&
    (strategy !== 'page' || /text\/html/i.test(response.headers.get('Content-Type') ?? ''))

  const trim = async (name: string, max: number) => {
    if (!max) return
    const cache = await sw.caches.open(name)
    const keys = await cache.keys()
    // Keys come back oldest first.
    for (const key of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(key.url)
  }

  const read = async (strategy: Strategy, url: URL) => {
    const [name] = home(strategy, url.pathname)
    return (await sw.caches.open(name)).match(keyOf(strategy, url))
  }

  const write = async (strategy: Strategy, url: URL, response: Response) => {
    const [name, max] = home(strategy, url.pathname)
    await (await sw.caches.open(name)).put(keyOf(strategy, url), response)
    await trim(name, max)
  }

  /**
   * Fetch and keep, when the answer may be kept. The caller gets the response at once and whatever
   * the cache does: the write is handed to `later`, and a write that fails (storage full) only
   * means nothing was kept.
   */
  const fetchAndKeep = async (
    strategy: Strategy,
    url: URL,
    request: string | Request,
    later: (work: Promise<unknown>) => void,
    init?: RequestInit
  ) => {
    const response = await sw.fetch(request, init)
    if (storable(response, strategy))
      later(write(strategy, url, response.clone() as Response).catch(() => undefined))
    return response
  }

  /**
   * The hashed files a page, script or stylesheet names. Fonts are in every stylesheet for every
   * script; only the Latin WOFF2 files are taken, the ones an English page loads.
   */
  const referenced = (text: string, base: URL) => {
    const found: URL[] = []
    const relative = base.pathname.startsWith('/_astro/')
    for (const match of text.matchAll(/["'(=]((?:\/_astro\/|\.\/)[\w.@~-]+\.[a-z0-9]+)/g)) {
      const ref = match[1] ?? ''
      if (ref.startsWith('./') && !relative) continue
      const url = new URL(ref, base)
      if (!url.pathname.startsWith('/_astro/')) continue
      if (
        /\.(woff2?|ttf|otf|eot)$/.test(url.pathname) &&
        !/-latin-\d[^/]*\.woff2$/.test(url.pathname)
      )
        continue
      found.push(url)
    }
    return found
  }

  /**
   * Install: fetch the shell, then every hashed file the shell's pages need, followed through
   * the scripts' own imports. The list is read from the built pages instead of being written
   * into the worker, so it cannot disagree with them. A shell path that fails fails the install;
   * a hashed file that fails is only missed. Every
   * request has a time limit, so one that stalls cannot hold the install open.
   */
  const install = async () => {
    const shell = await sw.caches.open(SHELL)
    const queue: URL[] = []
    await Promise.all(
      config.shell.map(async path => {
        const url = new URL(path, origin)
        // `no-cache`: ask the server, so a new build's shell is never filled from the HTTP cache.
        const response = await sw.fetch(url.href, {
          cache: 'no-cache',
          signal: AbortSignal.timeout(config.installTimeout)
        })
        if (!response.ok || response.type !== 'basic' || response.redirected)
          throw new Error(`precache ${path}: ${response.status}`)
        if (/text\/html/i.test(response.headers.get('Content-Type') ?? ''))
          queue.push(...referenced(await response.clone().text(), url))
        await shell.put(url.href, response)
      })
    )

    const assets = await sw.caches.open(ASSETS)
    const seen = new Set<string>()
    for (let url = queue.shift(); url; url = queue.shift()) {
      if (seen.has(url.href)) continue
      seen.add(url.href)
      try {
        // A file already held is put again, not fetched: that makes it the newest, so the
        // count limit drops files of old builds before files this build still uses.
        const response =
          (await assets.match(url.href)) ??
          (await sw.fetch(url.href, { signal: AbortSignal.timeout(config.installTimeout) }))
        if (!storable(response, 'immutable')) continue
        if (/\.(js|css)$/.test(url.pathname))
          queue.push(...referenced(await response.clone().text(), url))
        await assets.put(url.href, response)
      } catch {
        // Missed now; cached when a page asks for it.
      }
    }
    // Take over at once. Safe here because nothing the worker serves is tied to its build:
    // pages come from the network and hashed files are kept across builds, so an open tab on
    // the old build keeps working under the new worker.
    await sw.skipWaiting()
  }

  const activate = async () => {
    const keep = [SHELL, PAGES, ASSETS, DATA]
    // Only this worker's own kinds of cache: an earlier build's shell, or a retired version.
    for (const name of await sw.caches.keys())
      if (
        name.startsWith(`${config.prefix}-`) &&
        /^(shell-.+|(pages|assets|data)-v\d+)$/.test(name.slice(config.prefix.length + 1)) &&
        !keep.includes(name)
      )
        await sw.caches.delete(name)
    await trim(ASSETS, config.maxAssets)
    // Control the page that registered the worker, so what it opens next is kept.
    await sw.clients.claim()
  }

  /**
   * The network first. Offline: the page as last seen, then its app's page, then the offline
   * page. A connection that stalls counts as offline for a page with a saved copy or an app's
   * page: after `config.pageTimeout` that is shown, and the network's answer, if it comes, is
   * kept for next time. A page is kept under its path alone, so a page route's HTML must not
   * depend on its query.
   */
  const page = async (event: FetchLike, url: URL) => {
    const later = (work: Promise<unknown>) => event.waitUntil(work)
    const slashed = new URL(url.href)
    if (!slashed.pathname.endsWith('/')) slashed.pathname += '/'
    const saved = async () => (await read('page', url)) ?? (await read('page', slashed))

    // An address inside an app (`/build/c/<id>/`) is that app's one page: offline, its shell.
    const app = config.apps.find(
      root =>
        url.pathname === root || url.pathname.startsWith(root.endsWith('/') ? root : `${root}/`)
    )
    const appShell = async () => (app ? read('page', new URL(app, origin)) : undefined)

    const network = fetchAndKeep('page', url, event.request, later)
    let timer: ReturnType<typeof setTimeout> | undefined
    const stalled = new Promise<void>(resolve => {
      timer = setTimeout(resolve, config.pageTimeout)
    }).then(async () => (await saved()) ?? (await appShell()) ?? network)
    try {
      const response = await Promise.race([network, stalled])
      // Shown from the saved copy: let the request finish, so the page is fresh next time.
      event.waitUntil(network.catch(() => undefined))
      return response
    } catch (error) {
      const cached =
        (await saved()) ??
        (await appShell()) ??
        (await read('page', new URL(config.offline, origin)))
      if (cached) return cached
      throw error
    } finally {
      clearTimeout(timer)
    }
  }

  const cacheFirst = async (event: FetchLike, url: URL) =>
    (await read('immutable', url)) ??
    fetchAndKeep('immutable', url, event.request, work => event.waitUntil(work))

  /** The cached copy now, and a fresh one for next time, asked of the server, not the HTTP cache. */
  const refresh = async (event: FetchLike, url: URL) => {
    const cached = await read('refresh', url)
    const fresh = fetchAndKeep('refresh', url, event.request, work => event.waitUntil(work), {
      cache: 'no-cache'
    })
    if (!cached) return fresh
    event.waitUntil(fresh.catch(() => undefined))
    return cached
  }

  /**
   * The page that registered the worker was loaded before the worker controlled it, so nothing
   * of it was kept. It sends its own address and the files it loaded; they are fetched (from the
   * HTTP cache, mostly) and kept as if the worker had seen them.
   */
  const warm = async (pageUrl: unknown, urls: unknown[]) => {
    const writes: Promise<unknown>[] = []
    const wanted: [Strategy, URL][] = []
    const add = (raw: unknown, mode: string) => {
      if (typeof raw !== 'string') return
      try {
        // A page may send its addresses relative: they are read on this origin.
        const url = new URL(raw, origin)
        const strategy = strategyFor({ url: url.href, method: 'GET', mode }, origin)
        if (strategy === 'bypass' || (strategy === 'page') !== (mode === 'navigate')) return
        wanted.push([strategy, url])
      } catch {
        // Not an address: skipped.
      }
    }
    add(pageUrl, 'navigate')
    for (const raw of urls.slice(0, 80)) add(raw, 'no-cors')
    for (const [strategy, url] of wanted) {
      try {
        url.hash = ''
        if (!(await read(strategy, url)))
          await fetchAndKeep(strategy, url, url.href, work => writes.push(work))
      } catch {
        // Offline already, or the file is gone: nothing to keep.
      }
    }
    await Promise.all(writes)
  }

  sw.addEventListener('install', event => event.waitUntil(install()))
  sw.addEventListener('activate', event => event.waitUntil(activate()))
  sw.addEventListener('fetch', event => {
    const { request } = event
    const strategy = strategyFor(
      { url: request.url, method: request.method, mode: request.mode },
      origin
    )
    // Not answering leaves the request to the browser, untouched: sign-in, the account's API,
    // writes, other origins. A ranged request is left alone too; a cache holds whole files.
    if (strategy === 'bypass' || request.headers.has('Range')) return
    const url = new URL(request.url)
    event.respondWith(
      strategy === 'page'
        ? page(event, url)
        : strategy === 'immutable'
          ? cacheFirst(event, url)
          : refresh(event, url)
    )
  })
  sw.addEventListener('message', event => {
    const data = event.data as { type?: unknown; page?: unknown; urls?: unknown } | null
    if (data?.type === 'warm' && Array.isArray(data.urls))
      event.waitUntil(warm(data.page, data.urls))
  })
}

/** Text for a `//` comment: one line, whatever it was given. */
const oneLine = (text: string): string => text.replace(/[\r\n\u2028\u2029]+/g, ' ')

/** What a site gives {@link serviceWorkerSource}. */
export interface ServiceWorkerSourceOptions {
  /** The site's name, for the file's first line. */
  site: string
  config: WorkerConfig
  strategyFor: StrategyFor
}

/**
 * The text of `/sw.js`: the worker and the site's routing as source, called
 * with this build's settings. Written so the worker is type-checked and tested
 * as TypeScript with no second bundle: `Function.prototype.toString` gives
 * each one's compiled JavaScript. Serve it from a pre-rendered route, with a
 * new `config.version` each build, so the browser installs it.
 */
export function serviceWorkerSource(options: ServiceWorkerSourceOptions): string {
  const routing = options.strategyFor.toString()
  // A method shorthand (`strategyFor(r, o) {…}`) or a bound function isn't a
  // function expression: refused here, not as a worker that never installs.
  try {
    if (routing.includes('[native code]')) throw new Error('native')
    new Function(`return (${routing})`)
  } catch {
    throw new Error(
      'serviceWorkerSource: strategyFor must be a plain, self-contained function (a function declaration or an arrow)'
    )
  }
  if (!/^[a-z0-9]+$/i.test(options.config.prefix))
    throw new Error('serviceWorkerSource: config.prefix must be letters and digits')
  return [
    `// ${oneLine(options.site)} service worker, build ${oneLine(options.config.version)}. Source: @kithtown/astro/sw.`,
    `(${serviceWorker.toString()})(`,
    `  self,`,
    `  ${JSON.stringify(options.config)},`,
    `  ${routing},`,
    `)`,
    ''
  ].join('\n')
}
