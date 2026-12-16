import { signedIn } from './sign-in.ts'
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, schema } from '../src/db/index.ts'
import { createApp } from '../src/http/app.ts'
import { SESSION_COOKIE } from '../src/console/cookies.ts'
import { publicPage, sweepFeedback } from '../src/feedback.ts'
import { deleteUserData } from '../src/privacy/delete.ts'
import { fakeDiscord } from './discord.ts'

/** Suggest or report: a signed-in note waits in D1 and is filed as a public issue with no name. */
const app = createApp()
const discord = await fakeDiscord()

function testEnv() {
  return { ...discord.env(env), CONSOLE_SESSION_SECRET: 'a-secret' }
}

async function as(userId: string) {
  return `${SESSION_COOKIE}=${await signedIn(testEnv(), userId, new Date())}`
}

function send(body: unknown, cookie?: string) {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (cookie) headers.cookie = cookie
  return app.fetch(
    new Request('https://kith.test/api/v1/feedback', {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    }),
    testEnv()
  )
}

const notes = () => db(env).select().from(schema.feedback).all()

beforeEach(async () => {
  for (const t of ['feedback', 'users']) await env.DB.prepare(`DELETE FROM ${t}`).run()
  await db(env)
    .insert(schema.users)
    .values({ discordId: '1001', username: 'ana', globalName: 'Ana', feedToken: 't-1001' })
})

describe('POST /api/v1/feedback', () => {
  it('takes a signed-in note, keeping only the safe part of its page', async () => {
    const res = await send(
      {
        kind: 'report',
        text: 'The agenda shows the wrong day.',
        page: '/tables/abc123/roster?x=1'
      },
      await as('1001')
    )
    expect(res.status).toBe(200)
    expect(await notes()).toMatchObject([
      { sender: '1001', source: 'site', kind: 'report', page: '/tables/', issue: null }
    ])
  })

  it('refuses a stranger, a short note and the sixth of a day', async () => {
    expect((await send({ text: 'A long enough note.' })).status).toBe(401)
    const cookie = await as('1001')
    expect((await send({ text: 'short' }, cookie)).status).toBe(400)
    for (let i = 0; i < 5; i++)
      expect((await send({ text: `Idea number ${i}, please.` }, cookie)).status).toBe(200)
    const sixth = await send({ text: 'One idea too many.' }, cookie)
    expect(sixth.status).toBe(429)
    expect(await notes()).toHaveLength(5)
  })

  it('leaves with Delete my data', async () => {
    await send({ text: 'An idea for the dashboard.' }, await as('1001'))
    const receipt = await deleteUserData(testEnv(), '1001')
    expect(receipt.removed.feedback).toBe(1)
    expect(await notes()).toEqual([])
  })
})

describe('the sweep', () => {
  it('without a token, notes wait', async () => {
    await send({ text: 'An idea for the dashboard.' }, await as('1001'))
    expect(await sweepFeedback(testEnv())).toMatchObject({ filed: 0 })
    expect(await notes()).toHaveLength(1)
  })
})

describe('publicPage', () => {
  it('names only the first segment, never a query or an id', () => {
    expect(publicPage('/account/')).toBe('/account/')
    expect(publicPage('/tables/abc/roster')).toBe('/tables/')
    expect(publicPage('/')).toBe('/')
    expect(publicPage('https://evil.example/')).toBeNull()
    expect(publicPage(3)).toBeNull()
    expect(publicPage('/tables%2Fsecret-invite')).toBe('/')
    expect(publicPage('/abc123/')).toBe('/')
  })
})
