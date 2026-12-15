import { describe, expect, test } from 'bun:test'
import { ROLLS_BY_RANDSUM, botFooter, familyCredit, sourceField } from '../src/index'

describe('botFooter', () => {
  test('names the site that summoned the bot, then Rolls by Randsum', () => {
    expect(botFooter('salvageunion.io')).toBe(
      '[salvageunion.io](https://salvageunion.io) \\|\\| Rolls by [Randsum](https://randsum.dev)'
    )
  })

  test('takes the site URL too, showing only its domain', () => {
    expect(botFooter('https://duality.town/')).toBe(
      '[duality.town](https://duality.town) \\|\\| Rolls by [Randsum](https://randsum.dev)'
    )
  })

  test('reads as the plain footer once Discord draws the links', () => {
    const plain = botFooter('salvageunion.io')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\\(.)/g, '$1')
    expect(plain).toBe('salvageunion.io || Rolls by Randsum')
  })
})

describe('sourceField', () => {
  test('labels the citation as its own field', () => {
    expect(sourceField('Core Book p.12')).toBe('**Source** Core Book p.12')
  })
})

describe('familyCredit (deprecated)', () => {
  test('still credits Randsum on a card that rolls', () => {
    expect(familyCredit()).toContain(ROLLS_BY_RANDSUM)
  })
})
