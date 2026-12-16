import { privacyBasics } from '@kithtown/core'
import { describe, expect, it } from 'vitest'

// public/privacy.html is static (it must load on the old hosts too), so the
// family's shared sections are written into it by hand. This keeps them word
// for word what @kithtown/core says every site promises.
const page = Object.values(
  import.meta.glob('../public/privacy.html', { query: '?raw', import: 'default', eager: true })
)[0] as string
const text = page
  .replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ')

describe('the privacy page', () => {
  const sections = privacyBasics({ site: 'Kith.town', contact: 'kith@alxjrvs.com', signIn: 'own' })
  for (const section of sections) {
    it(`carries the shared "${section.heading}" section`, () => {
      expect(page).toContain(`id="${section.id}"`)
      expect(text).toContain(section.heading)
      for (const line of [...section.paragraphs, ...(section.items ?? [])])
        expect(text).toContain(line)
    })
  }

  it('says the brand as Kith.town, never a bare server organiser', () => {
    expect(text).not.toContain("server's organiser")
  })
})
