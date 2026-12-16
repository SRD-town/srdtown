import { describe, expect, test } from 'bun:test'
import { KITH_ACCOUNT_URL, kithAccountSettings, privacyBasics } from '../src/privacy'

describe('privacyBasics', () => {
  test('names the site and the contact, in the same sections everywhere', () => {
    const sections = privacyBasics({ site: 'Ex.town', contact: 'hi@ex.town', signIn: 'kith' })
    expect(sections.map(s => s.id)).toEqual([
      'who-runs-it',
      'email',
      'never',
      'your-rights',
      'children',
      'changes'
    ])
    const text = JSON.stringify(sections)
    expect(text).toContain('Ex.town')
    expect(text).toContain('hi@ex.town')
  })

  test('says what email each kind of site sends', () => {
    const email = (signIn: 'kith' | 'own' | 'none'): string =>
      privacyBasics({ site: 'Ex.town', contact: 'x', signIn })
        .find(s => s.id === 'email')
        ?.paragraphs.join(' ') ?? ''
    expect(email('kith')).toContain('sends no email')
    expect(email('kith')).toContain(KITH_ACCOUNT_URL)
    expect(email('own')).toContain('off until you do')
    expect(email('none')).toContain('no accounts')
  })

  test('promises no marketing mail', () => {
    const never = privacyBasics({ site: 'Ex.town', contact: 'x', signIn: 'own' }).find(
      s => s.id === 'never'
    )
    expect(never?.items?.join(' ')).toContain('marketing')
  })
})

describe('kithAccountSettings', () => {
  test('links to Kith.town and names the site', () => {
    const words = kithAccountSettings('Ex.town')
    expect(words.href).toBe(KITH_ACCOUNT_URL)
    expect(words.body).toContain('Ex.town')
  })
})
