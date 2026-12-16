import { describe, expect, test } from 'bun:test'
import {
  decodeLinkCode,
  encodeLinkCode,
  MAX_UNPACKED_BYTES,
  packLinkCode,
  streamCharacter,
  unpackLinkCode,
  VELLUM_APP_URL,
  vellumUrl
} from '@kithtown/core'

/** Vellum's own encoder before the kit had one, kept to prove old links still read. */
function vellumLegacyEncode(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** scoundrel.town's encoder before the kit had one: deflate-raw, then base64url. */
async function scoundrelLegacyEncode(value: unknown): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(value))
  const out = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  const bytes = new Uint8Array(await new Response(out).arrayBuffer())
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const VALUE = { name: 'Zoë “Ash” Ward', hp: [0, 1], nested: { ok: true, n: 3.5 } }

describe('plain link codes', () => {
  test('round-trip, Unicode included, with no padding', () => {
    const code = encodeLinkCode(VALUE)
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(decodeLinkCode(code)).toEqual(VALUE)
  })

  test('match what Vellum wrote before, byte for byte', () => {
    expect(encodeLinkCode(VALUE)).toBe(vellumLegacyEncode(VALUE))
    expect(encodeLinkCode({ a: 1 })).toBe('eyJhIjoxfQ')
  })

  test('read every padding length', () => {
    for (const value of ['a', 'ab', 'abc', { k: 'xyz' }]) {
      expect(decodeLinkCode(encodeLinkCode(value))).toEqual(value)
    }
  })

  test('a big value round-trips', () => {
    const big = { text: 'x'.repeat(200_000) }
    expect(decodeLinkCode(encodeLinkCode(big))).toEqual(big)
  })

  test('anything else reads as undefined', () => {
    for (const bad of ['', 'a', 'not base64!', 'eyJhIjox', '_w', btoa('{oops')]) {
      expect(decodeLinkCode(bad)).toBeUndefined()
    }
  })
})

describe('packed link codes', () => {
  test('round-trip and are shorter for big values', async () => {
    const big = { rows: Array.from({ length: 200 }, (_, i) => ({ i, name: 'repeat me' })) }
    const packed = await packLinkCode(big)
    expect(packed.length).toBeLessThan(encodeLinkCode(big).length)
    expect(await unpackLinkCode(packed)).toEqual(big)
  })

  test('match what scoundrel.town wrote before', async () => {
    expect(await packLinkCode(VALUE)).toBe(await scoundrelLegacyEncode(VALUE))
    expect(await unpackLinkCode(await scoundrelLegacyEncode(VALUE))).toEqual(VALUE)
  })

  test('unpack reads plain codes too', async () => {
    expect(await unpackLinkCode(encodeLinkCode(VALUE))).toEqual(VALUE)
    expect(await unpackLinkCode(vellumLegacyEncode(VALUE))).toEqual(VALUE)
  })

  test('a code that would inflate past the cap unpacks to undefined', async () => {
    const bomb = await packLinkCode({ zeros: '0'.repeat(MAX_UNPACKED_BYTES + 10) })
    expect(bomb.length).toBeLessThan(20_000)
    expect(await unpackLinkCode(bomb)).toBeUndefined()
  })

  test('anything else unpacks to undefined', async () => {
    for (const bad of ['', 'a', 'not base64!', 'AAAA', encodeLinkCode('x').slice(0, -1)]) {
      expect(await unpackLinkCode(bad)).toBeUndefined()
    }
  })
})

describe('streamCharacter', () => {
  const sheet = {
    name: 'Aisha',
    class: 'Wizard',
    ancestry: 'Elf',
    subclass: 'School of Knowledge',
    community: '',
    level: 3,
    hope: 4,
    hp: { marked: 2, slots: 7 },
    stress: { marked: 0, slots: 6 },
    armor: { marked: 1, slots: 3 },
    thresholds: { major: 8, severe: 15 },
    conditions: ['Vulnerable', 'Dazed']
  }

  test('fills tracks from the left and keeps known conditions only', () => {
    expect(streamCharacter(sheet)).toEqual({
      version: 1,
      system: 'daggerheart',
      identity: {
        name: 'Aisha',
        class: 'Wizard',
        ancestry: 'Elf',
        subclass: 'School of Knowledge',
        level: 3
      },
      stats: { hope: 4, hp: [0, 1], stress: [], armorSlots: [0] },
      slotCounts: { hp: 7, stress: 6, armorSlots: 3 },
      thresholds: { major: 8, severe: 15 },
      conditions: { core: { hidden: false, restrained: false, vulnerable: true }, feature: {} },
      featureConditions: []
    })
  })

  test('fills blanks so Vellum accepts the link, and clamps marks to slots', () => {
    const c = streamCharacter({ ...sheet, name: ' ', class: '', hp: { marked: 9, slots: 3 } })
    expect(c.identity.name).toBe('Unknown')
    expect(c.identity.class).toBe('Unknown')
    expect(c.stats.hp).toEqual([0, 1, 2])
    expect(streamCharacter({ ...sheet, hope: 8 }).stats.hope).toBe(6)
  })

  test('vellumUrl carries it in ?c=', () => {
    const c = streamCharacter(sheet)
    const url = new URL(vellumUrl(c))
    expect(`${url.origin}${url.pathname}`).toBe(VELLUM_APP_URL)
    expect(decodeLinkCode(url.searchParams.get('c') ?? '')).toEqual(c)
    expect(vellumUrl(c, 'http://localhost:5173/app/')).toStartWith('http://localhost:5173/app/?c=')
  })
})
