import { verifyDiscordRequest } from '@kithtown/bot/verify'
import { describe, expect, it } from 'vitest'
import { fakeDiscord } from './discord.ts'

// The check itself is the kit's (@kithtown/bot/verify, tested there); this
// holds that it runs in workerd against the signatures Kith's tests make.
const discord = await fakeDiscord()
const rawBody = JSON.stringify({ type: 1 })
const check = (signature: string | null, timestamp: string | null, body = rawBody) =>
  verifyDiscordRequest({ publicKey: discord.publicKeyHex, signature, timestamp, rawBody: body })

describe('verifyDiscordRequest in workerd', () => {
  it('accepts a signature over timestamp + body', async () => {
    const { signature, timestamp } = await discord.sign(rawBody)
    expect(await check(signature, timestamp)).toBe(true)
  })

  it('rejects a tampered body, another key, or missing headers', async () => {
    const { signature, timestamp } = await discord.sign(rawBody)
    expect(await check(signature, timestamp, `${rawBody} `)).toBe(false)
    const other = await fakeDiscord()
    const theirs = await other.sign(rawBody)
    expect(await check(theirs.signature, theirs.timestamp)).toBe(false)
    expect(await check(null, timestamp)).toBe(false)
    expect(await check(signature, null)).toBe(false)
  })

  it('rejects a stale timestamp, which the old check let through', async () => {
    const stale = String(Math.floor(Date.now() / 1000) - 10 * 60)
    const { signature, timestamp } = await discord.sign(rawBody, stale)
    expect(await check(signature, timestamp)).toBe(false)
  })
})
