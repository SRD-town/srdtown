import { env } from 'cloudflare:test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/http/app.ts'

/**
 * The browser posts its errors to /__errors (web/src/observability.ts); the
 * Worker logs each one as an Error, so Workers Issues groups it.
 */
const app = createApp()
const post = (body: string) =>
  app.request(
    'https://kith.town/__errors',
    { method: 'POST', headers: { 'content-type': 'text/plain' }, body },
    env
  )

describe('/__errors', () => {
  afterEach(() => vi.restoreAllMocks())

  it('logs a report and answers 204', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const response = await post(
      JSON.stringify({
        name: 'TypeError',
        message: 'x is undefined',
        url: 'https://kith.town/inbox'
      })
    )
    expect(response.status).toBe(204)
    expect(logged).toHaveBeenCalledOnce()
  })

  it('refuses what is not a report, and anything but a POST', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await post('not json')).status).toBe(400)
    const get = await app.request('https://kith.town/__errors', {}, env)
    expect(get.status).toBe(405)
  })
})
