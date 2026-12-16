import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import type { AuthConfig, SessionAnswer } from '../src/auth'
import { AUTH_PATHS, createAuth } from '../src/auth'
import { GOOGLE_SIGN_IN_SQL, PASSWORD_SIGN_IN_SQL, SIGN_IN_SQL } from '../src/d1'
import { testDatabase } from '../src/d1/testing'

const ORIGIN = 'https://site.example'
let discordUser: Record<string, unknown>
let googleClaims: Record<string, unknown>
let tokenCalls: string[]

const b64 = (value: unknown): string =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

beforeEach(() => {
  tokenCalls = []
  discordUser = { id: '80351110224678912', username: 'wren', global_name: 'Wren', avatar: null }
  googleClaims = {
    iss: 'https://accounts.google.com',
    aud: 'g-client',
    sub: '1098765432109876543',
    email: 'Wren@Example.com',
    email_verified: true,
    name: 'Wren G',
    picture: 'https://lh3.googleusercontent.com/a/wren'
  }
  spyOn(globalThis, 'fetch').mockImplementation((async (
    input: string | URL | Request,
    init?: RequestInit
  ) => {
    const request = input instanceof Request ? input : new Request(String(input), init)
    if (request.url === 'https://discord.com/api/oauth2/token')
      return Response.json({ access_token: 'discord-token', token_type: 'Bearer' })
    if (request.url === 'https://discord.com/api/v10/users/@me') return Response.json(discordUser)
    if (request.url === 'https://oauth2.googleapis.com/token') {
      tokenCalls.push(await request.text())
      return Response.json({
        access_token: 'google-token',
        token_type: 'Bearer',
        id_token: `${b64({ alg: 'RS256' })}.${b64(googleClaims)}.sig`
      })
    }
    return new Response('unexpected', { status: 500 })
  }) as unknown as typeof fetch)
  spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => {
  ;(globalThis.fetch as unknown as { mockRestore(): void }).mockRestore()
  ;(console.error as unknown as { mockRestore(): void }).mockRestore()
})

function config(overrides: Partial<AuthConfig> = {}): AuthConfig {
  return {
    sql: testDatabase({ sql: [SIGN_IN_SQL, PASSWORD_SIGN_IN_SQL, GOOGLE_SIGN_IN_SQL] }),
    discord: { clientId: 'client', clientSecret: 'secret' },
    google: { clientId: 'g-client', clientSecret: 'g-secret' },
    password: { site: 'Test Town' },
    cookiePrefix: 'tt',
    frontDoor: '/app/',
    ...overrides
  }
}

const get = (path: string, cookie = '') => new Request(`${ORIGIN}${path}`, { headers: { cookie } })
const cookiesOf = (res: Response) => res.headers.getSetCookie().map(c => c.split(';')[0] ?? '')
const cookie = (res: Response, name: string) =>
  cookiesOf(res).find(x => x.startsWith(`${name}=`)) ?? ''

async function answer(request: Request, c: AuthConfig): Promise<Response> {
  const res = await createAuth(c).handle(request, { waitUntil: () => undefined })
  if (res === null) throw new Error(`no answer for ${request.url}`)
  return res
}

/** A provider's round trip, `start` its first path: the answer the callback gives. */
async function roundTrip(
  c: AuthConfig,
  start: string,
  callback: string,
  oauth: string,
  session = ''
): Promise<Response> {
  const begin = await answer(get(start, session), c)
  const state = new URL(begin.headers.get('location') ?? '').searchParams.get('state')
  const jar = [cookie(begin, oauth), session].filter(Boolean).join('; ')
  return answer(get(`${callback}?code=abc&state=${state}`, jar), c)
}

const google = (c: AuthConfig, query = '?to=/app/x', session = '') =>
  roundTrip(
    c,
    `${AUTH_PATHS.googleSignIn}${query}`,
    AUTH_PATHS.googleCallback ?? '',
    'tt_google',
    session
  )
const discord = (c: AuthConfig, query = '?to=/app/x', session = '') =>
  roundTrip(c, `${AUTH_PATHS.signIn}${query}`, AUTH_PATHS.callback, 'tt_oauth', session)

async function who(c: AuthConfig, session: string): Promise<SessionAnswer | null> {
  const res = await answer(get(AUTH_PATHS.session, session), c)
  return res.status === 200 ? ((await res.json()) as SessionAnswer) : null
}

async function emailAccount(c: AuthConfig): Promise<string> {
  const res = await answer(
    new Request(`${ORIGIN}${AUTH_PATHS.signUp}`, {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'wren@example.com', password: 'correct horse', name: 'Wren' })
    }),
    c
  )
  return cookie(res, 'tt_session')
}

describe('Google sign-in', () => {
  test('sends the player to Google with PKCE, the account chooser and this origin’s callback', async () => {
    const res = await answer(get(AUTH_PATHS.googleSignIn ?? ''), config())
    const to = new URL(res.headers.get('location') ?? '')
    expect(to.origin).toBe('https://accounts.google.com')
    expect(to.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/auth/google/callback/`)
    expect(to.searchParams.get('scope')).toBe('openid email profile')
    expect(to.searchParams.get('code_challenge_method')).toBe('S256')
    expect(to.searchParams.get('prompt')).toBe('select_account')
  })

  test('makes the account on the first sign-in, and finds it again after', async () => {
    const c = config()
    const first = await google(c)
    expect(first.headers.get('location')).toBe('/app/x')
    const me = await who(c, cookie(first, 'tt_session'))
    expect(me?.name).toBe('Wren G')
    expect(me?.person).toBe(`account:${me?.account}`)
    expect(me?.methods).toEqual({ discord: false, google: true, password: false })
    const again = await who(c, cookie(await google(c), 'tt_session'))
    expect(again?.account).toBe(me?.account ?? 'none')
    expect(tokenCalls[0]).toContain('code_verifier=')
  })

  test('keeps the email only when Google says it is verified', async () => {
    const c = config()
    googleClaims.email_verified = false
    await google(c)
    expect(
      (await c.sql.first<{ email: string | null }>('select email from accounts'))?.email
    ).toBeNull()
  })

  test('never joins a password account by a matching email', async () => {
    const c = config()
    const mine = await who(c, await emailAccount(c))
    const viaGoogle = await who(c, cookie(await google(c), 'tt_session'))
    expect(viaGoogle?.account).not.toBe(mine?.account ?? 'none')
  })

  test('a forged or stale round trip signs no one in', async () => {
    const c = config()
    const res = await answer(get(`${AUTH_PATHS.googleCallback}?code=abc&state=forged`), c)
    expect(cookie(res, 'tt_session')).toBe('')
  })

  test('refuses a token Google issued for another client', async () => {
    const c = config()
    googleClaims.aud = 'someone-else'
    const res = await google(c)
    expect(cookie(res, 'tt_session')).toBe('')
  })

  test('a site without `google` does not answer the routes', async () => {
    const auth = createAuth(config({ google: undefined }))
    expect(await auth.handle(get(AUTH_PATHS.googleSignIn ?? ''))).toBeNull()
  })
})

describe('attaching a sign-in to the account', () => {
  test('Discord attaches to an email account, which becomes its Discord id to the rooms', async () => {
    const moved: string[][] = []
    const c = config({
      onPersonChange: async (id, from, to) => {
        moved.push([id, from, to])
      }
    })
    const session = await emailAccount(c)
    const before = await who(c, session)
    const res = await discord(c, '?link=1&to=/account/', session)
    expect(res.headers.get('location')).toBe('/account/')
    expect(cookie(res, 'tt_linked')).toBe('tt_linked=attached')
    expect(cookie(res, 'tt_session')).toBe('')
    const after = await who(c, session)
    expect(after?.account).toBe(before?.account ?? 'none')
    expect(after?.person).toBe('80351110224678912')
    expect(after?.methods).toEqual({ discord: true, google: false, password: true })
    expect(moved).toEqual([
      [before?.account ?? '', `account:${before?.account}`, '80351110224678912']
    ])
    // Signing in with that Discord now reaches the same account.
    const viaDiscord = await who(c, cookie(await discord(c), 'tt_session'))
    expect(viaDiscord?.account).toBe(before?.account ?? 'none')
  })

  test('refuses to attach Discord where the site cannot move what it keyed on the old name', async () => {
    const c = config()
    const session = await emailAccount(c)
    const res = await discord(c, '?link=1', session)
    expect(cookie(res, 'tt_linked')).toBe('tt_linked=failed')
    expect((await who(c, session))?.methods?.discord).toBe(false)
  })

  test('refuses a Discord another account signs in with, joining nothing', async () => {
    const c = config({ onPersonChange: async () => undefined })
    const other = await who(c, cookie(await discord(c), 'tt_session'))
    const session = await emailAccount(c)
    const res = await discord(c, '?link=1', session)
    expect(cookie(res, 'tt_linked')).toBe('tt_linked=taken')
    expect((await who(c, session))?.methods?.discord).toBe(false)
    expect((await who(c, cookie(await discord(c), 'tt_session')))?.account).toBe(
      other?.account ?? 'none'
    )
  })

  test('refuses a second Discord on an account that has one', async () => {
    const c = config()
    const session = cookie(await discord(c), 'tt_session')
    discordUser = { ...discordUser, id: '90000000000000001' }
    const res = await discord(c, '?link=1', session)
    expect(cookie(res, 'tt_linked')).toBe('tt_linked=has-other')
  })

  test('attaches Google to a Discord account', async () => {
    const c = config()
    const session = cookie(await discord(c), 'tt_session')
    const res = await google(c, '?link=1', session)
    expect(cookie(res, 'tt_linked')).toBe('tt_linked=attached')
    const viaGoogle = await who(c, cookie(await google(c), 'tt_session'))
    expect(viaGoogle?.person).toBe('80351110224678912')
  })

  test('attaches nothing when the site cannot move what it keyed on the old name', async () => {
    const c = config({
      onPersonChange: async () => {
        throw new Error('D1 down')
      }
    })
    const session = await emailAccount(c)
    const res = await discord(c, '?link=1', session)
    expect(cookie(res, 'tt_linked')).toBe('tt_linked=failed')
    expect((await who(c, session))?.methods?.discord).toBe(false)
  })

  test('a cancelled attach says so, and leaves the player signed in', async () => {
    const c = config()
    const session = await emailAccount(c)
    const begin = await answer(get(`${AUTH_PATHS.signIn}?link=1`, session), c)
    const jar = [cookie(begin, 'tt_oauth'), session].join('; ')
    const res = await answer(get(`${AUTH_PATHS.callback}?error=access_denied`, jar), c)
    expect(cookie(res, 'tt_linked')).toBe('tt_linked=failed')
    expect(await who(c, session)).not.toBeNull()
  })

  test('on a claimWaiting site, Discord made ahead for the player is taken over by signing in, not attached', async () => {
    const c = config({ claimWaiting: true, onPersonChange: async () => undefined })
    await c.sql.run(
      "insert into accounts (account_id, discord_id, created_at, updated_at) values ('ahead', 'pending:wren', 0, 0)"
    )
    const session = await emailAccount(c)
    const res = await discord(c, '?link=1', session)
    expect(cookie(res, 'tt_linked')).toBe('tt_linked=waiting')
  })

  test('a failed move puts a pending stand-in back as it was', async () => {
    const c = config({
      onPersonChange: async () => {
        throw new Error('D1 down')
      }
    })
    const session = await emailAccount(c)
    await c.sql.run(
      "update accounts set discord_id = 'pending:wren' where password_email is not null"
    )
    const res = await discord(c, '?link=1', session)
    expect(cookie(res, 'tt_linked')).toBe('tt_linked=failed')
    expect(
      (await c.sql.first<{ discord_id: string }>('select discord_id from accounts'))?.discord_id
    ).toBe('pending:wren')
    expect(console.error).toHaveBeenCalled()
  })

  test('signed out, it attaches nothing and says so', async () => {
    const c = config()
    const res = await google(c, '?link=1')
    expect(cookie(res, 'tt_linked')).toBe('tt_linked=signed-out')
    expect(cookie(res, 'tt_session')).toBe('')
  })
})
