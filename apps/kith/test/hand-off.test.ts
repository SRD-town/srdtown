import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/http/app.ts'
import { NEXT_COOKIE, SESSION_COOKIE, STATE_COOKIE } from '../src/console/cookies.ts'
import { HAND_OFF_PATH, SIGN_IN_PAGE } from '../src/console/hand-off.ts'
import { signedIn } from './sign-in.ts'

/**
 * Sign in with Kith: Kith gives a game site a pass for whoever is signed in,
 * and answers that site's Worker who it was. The flow itself is the kit's
 * (`@kithtown/worker/auth`, tested there); this is Kith's wiring of it.
 */
const app = createApp()
const STATE = 'S'.repeat(22)
const VERIFIER = 'v'.repeat(43)

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

const get = (path: string, cookie?: string) =>
  app.fetch(
    new Request(`https://kith.test${path}`, {
      redirect: 'manual',
      ...(cookie ? { headers: { cookie } } : {})
    }),
    env
  )

const redeem = (body: unknown) =>
  app.fetch(
    new Request(`https://kith.test${HAND_OFF_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    }),
    env
  )

async function ask(cookie?: string, extra = '') {
  const challenge = await sha256Hex(VERIFIER)
  return get(
    `${HAND_OFF_PATH}?for=salvageunion&state=${STATE}&challenge=${challenge}${extra}`,
    cookie
  )
}

beforeEach(async () => {
  await env.DB.prepare('DELETE FROM sign_in_passes').run()
  await env.DB.prepare('DELETE FROM sign_in_sessions').run()
  await env.DB.prepare('DELETE FROM sign_in_accounts').run()
  await env.DB.prepare('DELETE FROM users').run()
  await env.DB.prepare(
    "INSERT INTO users (discord_id, username, global_name, feed_token) VALUES ('1001', 'ada', 'Ada', 'ft-1001')"
  ).run()
})

describe('Sign in with Kith', () => {
  it('gives a signed-in visitor a pass for SalvageUnion.io, and answers its Worker once', async () => {
    const session = `${SESSION_COOKIE}=${await signedIn(env, '1001')}`
    const res = await ask(session)
    expect(res.status).toBe(302)
    const back = new URL(res.headers.get('location') ?? '')
    expect(back.origin + back.pathname).toBe('https://salvageunion.io/auth/hand-off/')
    expect(back.searchParams.get('from')).toBe('kith')
    expect(back.searchParams.get('state')).toBe(STATE)
    const code = back.searchParams.get('code') ?? ''
    expect(code).toMatch(/^[0-9a-f]{64}$/)

    const first = await redeem({ code, verifier: VERIFIER, for: 'salvageunion' })
    expect(first.status).toBe(200)
    const who = (await first.json()) as { account: string; discordId: string; name: string }
    expect(who.discordId).toBe('1001')
    expect(who.name).toBe('Ada')
    expect((await redeem({ code, verifier: VERIFIER, for: 'salvageunion' })).status).toBe(401)
  })

  it('sends a signed-out visitor from a "Sign in with Kith" button to sign in, then back', async () => {
    const res = await ask(undefined, '&sign-in=1')
    const page = new URL(res.headers.get('location') ?? '', 'https://kith.test')
    expect(page.pathname).toBe(SIGN_IN_PAGE)
    expect(page.searchParams.get('site')).toBe('salvageunion')
    const resume = page.searchParams.get('to') ?? ''
    expect(resume.startsWith(`${HAND_OFF_PATH}?for=salvageunion`)).toBe(true)
    const login = await get(`${page.pathname}${page.search}`)
    expect(login.headers.get('location')).toBe(
      `/console/login?${new URLSearchParams({ next: resume })}`
    )
  })

  it('sends a visitor who cancelled Discord back to the site signed out, not round again', async () => {
    const res = await ask(undefined, '&sign-in=1&signin=cancelled')
    const back = new URL(res.headers.get('location') ?? '')
    expect(back.origin).toBe('https://salvageunion.io')
    expect(back.searchParams.get('none')).toBe('1')
  })

  it('sends a signed-out visitor from a plain link back signed out', async () => {
    const res = await ask()
    expect(new URL(res.headers.get('location') ?? '').searchParams.get('none')).toBe('1')
  })

  it('sends a visitor whose Discord sign-in failed back to the site, not to an error page', async () => {
    const resume = `${HAND_OFF_PATH}?for=salvageunion&state=${STATE}&challenge=${await sha256Hex(VERIFIER)}&sign-in=1`
    const cookie = `${STATE_COOKIE}=expected; ${NEXT_COOKIE}=${encodeURIComponent(resume)}`
    const failed = await get('/console/callback?code=c&state=forged', cookie)
    const again = new URL(failed.headers.get('location') ?? '', 'https://kith.test')
    expect(again.pathname).toBe(HAND_OFF_PATH)
    expect(again.searchParams.get('signin')).toBe('failed')
    const back = await get(`${again.pathname}${again.search}`)
    expect(new URL(back.headers.get('location') ?? '').searchParams.get('none')).toBe('1')
  })

  it('gives no pass for somebody Kith no longer holds', async () => {
    const session = `${SESSION_COOKIE}=${await signedIn(env, '1001')}`
    await env.DB.prepare('DELETE FROM users').run()
    const res = await ask(session)
    expect(new URL(res.headers.get('location') ?? '').searchParams.get('none')).toBe('1')
  })

  it('gives nothing to a site it does not know', async () => {
    const session = `${SESSION_COOKIE}=${await signedIn(env, '1001')}`
    const res = await get(
      `${HAND_OFF_PATH}?for=evil&state=${STATE}&challenge=${'a'.repeat(64)}`,
      session
    )
    expect(res.status).toBe(400)
  })
})
