import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  addGuildMemberRole,
  getGuildMember,
  getUser,
  isClosedDm,
  isUnknownMember,
  openDm
} from '../src/discord/rest.ts'
import { mention, plainName, unnamed } from '../src/people.ts'

/**
 * Somebody signed in without Discord (`account:<id>`) is never named to
 * Discord: each call that takes a user id answers for them, in Discord's own
 * shape for somebody it can't reach, without a request going out. And no code
 * outside those calls may name a user to Discord, so a new call can't skip it.
 */
const auth = { DISCORD_BOT_TOKEN: 'token' }
const standIn = 'account:3f2a9c1e-0000-4000-8000-000000000000'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Discord calls for somebody without Discord', () => {
  it('answers without asking Discord', async () => {
    const fetched = vi.spyOn(globalThis, 'fetch')
    await expect(openDm(auth, standIn)).rejects.toSatisfy(isClosedDm)
    await expect(getGuildMember(auth, '1', standIn)).rejects.toSatisfy(isUnknownMember)
    await expect(addGuildMemberRole(auth, '1', standIn, '2')).rejects.toSatisfy(isUnknownMember)
    await expect(getUser(auth, standIn)).rejects.toSatisfy(isUnknownMember)
    expect(fetched).not.toHaveBeenCalled()
  })

  it('names them in words, never as a mention', () => {
    expect(mention(standIn, 'Bea')).toBe('**Bea**')
    expect(mention('123456789012345678', 'Cal')).toBe('<@123456789012345678>')
    expect(unnamed(standIn)).toBe('Someone')
    // One line, no markdown or link of their own.
    expect(plainName('Bea\n**Called off**\n-# [x](https://e.example)')).toBe(
      'Bea \\*\\*Called off\\*\\* \\-\\# \\[x\\](https\\://e.example)'
    )
    expect(plainName('  ')).toBe('Someone')
  })
})

const sources = import.meta.glob('../src/**/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true
}) as Record<string, string>

describe('the guard', () => {
  it('reads the sources', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(50)
  })

  it('is the only way a user id reaches Discord', () => {
    // A path naming a user or a member, or a DM's recipient: only `discord/rest.ts`,
    // whose calls refuse a stand-in.
    const naming = /\/users\/\$\{|\/members\/\$\{|recipient_id/
    const outside = Object.entries(sources)
      .filter(([path, text]) => !path.endsWith('/discord/rest.ts') && naming.test(text))
      .map(([path]) => path)
    expect(outside).toEqual([])
  })

  it('is the only place a mention is written', () => {
    // `people.ts` writes `<@id>` for a Discord id and a name for a stand-in.
    const writing = /<@\$\{/
    const outside = Object.entries(sources)
      .filter(([path, text]) => !path.endsWith('/people.ts') && writing.test(text))
      .map(([path]) => path)
    expect(outside).toEqual([])
  })
})
