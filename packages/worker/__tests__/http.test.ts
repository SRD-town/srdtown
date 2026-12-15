import { describe, expect, test } from 'bun:test'
import { notFoundPage } from '../src'

const assets = (answer: (url: URL) => Response) => {
  const asked: string[] = []
  return {
    asked,
    fetch: async (request: Request): Promise<Response> => {
      asked.push(new URL(request.url).pathname)
      return answer(new URL(request.url))
    }
  }
}

describe('notFoundPage', () => {
  test("serves the site's 404 page with a 404 no cache keeps", async () => {
    const binding = assets(
      () =>
        new Response('<h1>Not here</h1>', {
          headers: {
            'content-type': 'text/html',
            'content-security-policy': "default-src 'self'",
            'cache-control': 'public, max-age=31536000, immutable',
            etag: '"abc"',
            'last-modified': 'Mon, 14 Dec 2026 00:00:00 GMT'
          }
        })
    )
    const res = await notFoundPage(new Request('https://site.example/assets/gone.js'), binding)
    expect(binding.asked).toEqual(['/404'])
    expect(res.status).toBe(404)
    expect(await res.text()).toBe('<h1>Not here</h1>')
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(res.headers.get('content-security-policy')).toBe("default-src 'self'")
    expect(res.headers.get('etag')).toBeNull()
    expect(res.headers.get('last-modified')).toBeNull()
  })

  test('takes a dev server that renders the page with a 404', async () => {
    const binding = assets(
      () => new Response('<h1>dev</h1>', { status: 404, headers: { 'content-type': 'text/html' } })
    )
    const res = await notFoundPage(new Request('https://site.example/x'), binding)
    expect(await res.text()).toBe('<h1>dev</h1>')
  })

  test('a file at a later path beats a rendered HTML 404 at an earlier one', async () => {
    const binding = assets(url =>
      url.pathname === '/404.html'
        ? new Response('<h1>file</h1>', { headers: { 'content-type': 'text/html' } })
        : new Response('<h1>server</h1>', { status: 404, headers: { 'content-type': 'text/html' } })
    )
    const res = await notFoundPage(new Request('https://site.example/x'), binding)
    expect(await res.text()).toBe('<h1>file</h1>')
  })

  test('passes over a redirect to the next place the page may be', async () => {
    const binding = assets(url =>
      url.pathname === '/404/'
        ? new Response('<h1>slash</h1>', { headers: { 'content-type': 'text/html' } })
        : new Response(null, { status: 307, headers: { location: '/404/' } })
    )
    const res = await notFoundPage(new Request('https://site.example/x'), binding)
    expect(binding.asked).toEqual(['/404', '/404/'])
    expect(await res.text()).toBe('<h1>slash</h1>')
  })

  test('answers a bare line when the site has no 404 page', async () => {
    const binding = assets(() => new Response('nope', { status: 404 }))
    const res = await notFoundPage(new Request('https://site.example/x'), binding)
    expect(binding.asked).toEqual(['/404', '/404/', '/404.html'])
    expect(res.status).toBe(404)
    expect(await res.text()).toBe('Not found')
    expect(res.headers.get('content-type')).toBe('text/plain;charset=UTF-8')
  })

  test('a HEAD has no body', async () => {
    const binding = assets(
      () => new Response('<h1>x</h1>', { headers: { 'content-type': 'text/html' } })
    )
    const res = await notFoundPage(
      new Request('https://site.example/x', { method: 'HEAD' }),
      binding
    )
    expect(res.status).toBe(404)
    expect(res.body).toBeNull()
  })
})
