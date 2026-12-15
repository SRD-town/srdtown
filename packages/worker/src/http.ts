/** Small answers every Worker route gives the same way. */

/** A JSON answer that no cache keeps, with any cookies set. */
export function json(body: unknown, status = 200, cookies: readonly string[] = []): Response {
  const headers = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' })
  for (const c of cookies) headers.append('set-cookie', c)
  return new Response(JSON.stringify(body), { status, headers })
}

/** The error shape kit routes answer with a reason: `{ errorMessage }`. */
export function errorJson(status: number, errorMessage: string): Response {
  return json({ errorMessage }, status)
}

/** A `302` that no cache keeps, with any cookies set. */
export function redirect(location: string, cookies: readonly string[] = []): Response {
  const headers = new Headers({ location, 'cache-control': 'no-store' })
  for (const c of cookies) headers.append('set-cookie', c)
  return new Response(null, { status: 302, headers })
}

/** A cookie's value from the request, or `null`. */
export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=')
    if (key === name) return value.join('=')
  }
  return null
}

export interface CookieOptions {
  /** Default `/`. */
  path?: string | undefined
  /** Default `true`. */
  httpOnly?: boolean | undefined
}

/** A `SameSite=Lax` cookie, `Secure` on https. A `maxAgeS` of 0 clears it. */
export function setCookie(
  url: URL,
  name: string,
  value: string,
  maxAgeS: number,
  options: CookieOptions = {}
): string {
  const secure = url.protocol === 'https:' ? '; Secure' : ''
  const httpOnly = (options.httpOnly ?? true) ? '; HttpOnly' : ''
  return `${name}=${value}; Path=${options.path ?? '/'}; Max-Age=${maxAgeS}${httpOnly}; SameSite=Lax${secure}`
}

/**
 * Whether a write comes from this site's own page. A POST, PUT or DELETE from
 * another origin is refused: the cookie alone must not act for anyone.
 */
export function sameOrigin(request: Request, url: URL = new URL(request.url)): boolean {
  return request.headers.get('origin') === url.origin
}

/**
 * `raw` as a path on this site, or `fallback`. Parsed as a browser would
 * (which drops tabs and newlines and reads `\` as `/`), so whatever names
 * another host is refused, and only the path, query and hash are kept.
 */
export function sitePath(raw: string | null | undefined, fallback: string): string {
  if (!raw?.startsWith('/')) return fallback
  const here = 'https://site.invalid'
  let parsed: URL
  try {
    parsed = new URL(raw, here)
  } catch {
    return fallback
  }
  // `/.//host` resolves to the pathname `//host`, which a browser reads as another host.
  if (parsed.origin !== here || /^\/[/\\]/.test(parsed.pathname)) return fallback
  return `${parsed.pathname}${parsed.search}${parsed.hash}`
}

/** The asset binding's `fetch`, as `env.ASSETS` has it. */
export interface AssetFetcher {
  fetch(request: Request): Promise<Response>
}

/**
 * Where the 404 page may answer, in order: `/404` under the default
 * `html_handling` ("auto-trailing-slash"), `/404/` under
 * "force-trailing-slash", the file itself under "none". A path the asset
 * server redirects is passed over for the next.
 */
const NOT_FOUND_PATHS = ['/404', '/404/', '/404.html'] as const

/** Whether an asset answer is the 404 page: a file (200), or a dev server's render (an HTML 404). */
const isNotFoundPage = (page: Response): boolean =>
  page.ok ||
  (page.status === 404 && (page.headers.get('content-type') ?? '').startsWith('text/html'))

/**
 * A miss the Worker answers: the site's own 404 page, read through the asset
 * binding (so `_headers` gives it the site's CSP and the baseline), with a
 * 404 status that no cache keeps. A site with no 404 page gets a bare line.
 *
 * `_headers` matches the path, never the status: a 404 that Static Assets
 * serves for `/assets/missing.js` would carry that path's year-long cache. A
 * Worker that answers misses itself (`not_found_handling: "none"`) avoids it.
 * Not for `not_found_handling: "single-page-application"`, whose asset server
 * answers every missing path, `/404` included, with the app's shell.
 */
export async function notFoundPage(request: Request, assets: AssetFetcher): Promise<Response> {
  const head = request.method === 'HEAD'
  // A file (200) at any of the paths beats a rendered HTML 404, which a dev
  // server gives for the page and may give for a miss of its own.
  let rendered: Response | undefined
  let page: Response | undefined
  for (const path of NOT_FOUND_PATHS) {
    const answer = await assets.fetch(new Request(new URL(path, request.url), { method: 'GET' }))
    if (answer.ok) {
      page = answer
      break
    }
    if (rendered === undefined && isNotFoundPage(answer)) rendered = answer
    else await answer.body?.cancel()
  }
  if (page && rendered) await rendered.body?.cancel()
  page ??= rendered
  if (page) {
    const headers = new Headers(page.headers)
    headers.set('cache-control', 'no-store')
    // The file's own validators describe /404, not this answer.
    for (const name of ['etag', 'last-modified', 'age']) headers.delete(name)
    if (head) await page.body?.cancel()
    return new Response(head ? null : page.body, { status: 404, headers })
  }
  return new Response(head ? null : 'Not found', {
    status: 404,
    headers: { 'content-type': 'text/plain;charset=UTF-8', 'cache-control': 'no-store' }
  })
}
