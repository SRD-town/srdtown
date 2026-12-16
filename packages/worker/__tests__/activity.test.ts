import { describe, expect, test } from 'bun:test'
import {
  activityOrigin,
  browserMappings,
  isActivityLaunch,
  mappingProblems,
  probeMappings,
  serveActivityLaunch
} from '../src/activity'
import type { ActivityMappings } from '../src/activity/mappings'

const CONFIG: ActivityMappings = {
  clientId: '1442878052823470172',
  hosts: ['example.town', 'assets.example.town'],
  mappings: [
    { prefix: '/art', target: 'assets.example.town', probe: '/ok.txt' },
    { prefix: '/', target: 'example.town', probe: '/robots.txt' }
  ]
}

describe('the launch', () => {
  test('is the root with both frame ids', () => {
    expect(isActivityLaunch(new URL('https://x.town/?frame_id=f&instance_id=i'))).toBe(true)
    expect(isActivityLaunch(new URL('https://x.town/?frame_id=f'))).toBe(false)
    expect(isActivityLaunch(new URL('https://x.town/art/a.png?frame_id=f&instance_id=i'))).toBe(
      false
    )
  })

  const assets = {
    fetch: async (request: Request): Promise<Response> =>
      new Response(`<html>${new URL(request.url).pathname}</html>`, {
        headers: { 'content-type': 'text/html', etag: '"x"', 'content-length': '22' }
      })
  }

  test('answers the app shell, rewritten, for a launch', async () => {
    const res = await serveActivityLaunch(
      new Request('https://x.town/?frame_id=f&instance_id=i'),
      assets,
      { appPath: '/build/', rewrite: html => html.replace('<html>', '<html data-frame>') }
    )
    expect(await res?.text()).toBe('<html data-frame>/build/</html>')
    expect(res?.headers.get('etag')).toBeNull()
  })

  test('leaves any other visit to the caller', async () => {
    expect(
      await serveActivityLaunch(new Request('https://x.town/'), assets, { appPath: '/build/' })
    ).toBeNull()
  })
})

describe('the checked-in mappings', () => {
  test('a good list has no problems, and the browser gets all but the root', () => {
    expect(mappingProblems(CONFIG)).toEqual([])
    expect(
      browserMappings({
        ...CONFIG,
        mappings: [...CONFIG.mappings, { prefix: '/auth', target: 'example.town/auth' }]
      })
    ).toEqual([{ prefix: '/art', target: 'assets.example.town' }])
    expect(activityOrigin(CONFIG.clientId)).toBe('https://1442878052823470172.discordsays.com')
  })

  test('refuses a preview host, a scheme, a missing root and a repeat', () => {
    const problems = mappingProblems({
      ...CONFIG,
      clientId: 'nope',
      mappings: [
        { prefix: '/art', target: 'https://assets.example.town', probe: '/ok.txt' },
        { prefix: '/art', target: 'pr-1950-site.workers.dev', probe: 'x' },
        { prefix: '/auth/', target: 'example.town/auth', probe: '/' }
      ]
    })
    expect(problems).toEqual([
      'clientId "nope" is not a Discord application id',
      'mapping /art: the target is a host and path, with no scheme (https://assets.example.town)',
      'mapping /art: listed twice',
      "mapping /art: pr-1950-site.workers.dev is not one of the site's hosts (example.town, assets.example.town); never map a preview build",
      'mapping /art: the probe must start with /',
      'mapping /auth/: the prefix must not end with /',
      'no root mapping (/): the frame cannot load the site'
    ])
  })

  const answering = (proxy: Record<string, [number, string]>): typeof fetch =>
    (async (input: string | URL | Request) => {
      const url = String(input)
      const direct: Record<string, string> = {
        'https://assets.example.town/ok.txt': 'art',
        'https://example.town/robots.txt': 'robots'
      }
      if (url in direct) return new Response(direct[url])
      const hit = proxy[url]
      if (hit === undefined) throw new Error('unreachable')
      return new Response(hit[1], { status: hit[0] })
    }) as typeof fetch

  test('live: passes when the proxy answers what each target answers', async () => {
    const frame = 'https://1442878052823470172.discordsays.com'
    const results = await probeMappings(
      CONFIG,
      answering({ [`${frame}/art/ok.txt`]: [200, 'art'], [`${frame}/robots.txt`]: [200, 'robots'] })
    )
    expect(results.map(r => [r.prefix, r.ok])).toEqual([
      ['/art', true],
      ['/', true]
    ])
  })

  test('live: names a mapping the portal lost or points elsewhere', async () => {
    const frame = 'https://1442878052823470172.discordsays.com'
    const results = await probeMappings(
      CONFIG,
      answering({
        [`${frame}/art/ok.txt`]: [404, 'nothing here'],
        [`${frame}/robots.txt`]: [200, 'There is nothing here yet']
      })
    )
    expect(results.map(r => r.reason)).toEqual([
      "the proxy answered 404, the target 200: the portal's mapping is missing or wrong",
      'the proxy answered something else: the portal maps this prefix to another host'
    ])
  })

  test('live: a stale probe fails, and a declared status passes', async () => {
    const frame = 'https://1442878052823470172.discordsays.com'
    const fetcher = (async (input: string | URL | Request) =>
      String(input).endsWith('/gone.txt')
        ? new Response('missing', { status: 404 })
        : new Response('post only', { status: 405 })) as typeof fetch
    const results = await probeMappings(
      {
        ...CONFIG,
        mappings: [
          { prefix: '/art', target: 'assets.example.town', probe: '/gone.txt' },
          { prefix: '/', target: 'example.town', probe: '/errors', expect: 405 },
          { prefix: '/__errors', target: 'example.town/__errors' }
        ]
      },
      fetcher
    )
    expect(results.map(r => r.reason ?? 'ok')).toEqual([
      'the target answered 404, not 200: fix the probe',
      'ok',
      'ok'
    ])
    expect(results[2]?.skipped).toBe(true)
    expect(frame).toBe(activityOrigin(CONFIG.clientId))
  })
})
