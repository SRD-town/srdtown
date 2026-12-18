import { describe, expect, test } from 'bun:test'
import { createTermFinder, type Term } from '../src/index'

// An invented game's glossary.
const glossary: Term<string>[] = [
  { name: 'Coil', value: 'systems::coil' },
  { name: 'Coil Surge', value: 'tables::coil-surge' },
  { name: 'Cover', value: 'rules::cover' },
  { name: 'Tide Hook', value: 'systems::tide-hook' },
  { name: 'Yr', value: 'mounts::yr' },
  { name: 'Warden’s Vow', value: 'abilities::wardens-vow' },
  { name: 'Surge Table', value: 'tables::surge' },
  { name: 'Tide Hook', value: 'systems::duplicate' }
]

describe('createTermFinder', () => {
  const find = createTermFinder(() => glossary)
  const values = (text: string): string[] => find(text).map(t => t.value)

  test('longest name first, in the order the message names them', () => {
    expect(values('The Coil Surge hit, then the Tide Hook')).toEqual([
      'tables::coil-surge',
      'systems::tide-hook'
    ])
  })

  test('a one-word name needs its capital; a longer one matches in any case', () => {
    expect(values('take cover behind the coil')).toEqual([])
    expect(values('take Cover; grab the tide hook')).toEqual(['rules::cover', 'systems::tide-hook'])
  })

  test('skips one-word names shorter than the minimum', () => {
    expect(values('the Yr charges')).toEqual([])
    expect(createTermFinder(() => glossary, { minLength: 2 })('the Yr charges')).toHaveLength(1)
  })

  test('reports the words as written, each term once, the first meaning of a name kept', () => {
    expect(find('TIDE HOOK and tide hook')).toEqual([
      { value: 'systems::tide-hook', matched: 'TIDE HOOK' }
    ])
  })

  test('a possessive finds its term', () => {
    expect(values("the Coil's core")).toEqual(['systems::coil'])
    expect(values("my tide hook's reach")).toEqual(['systems::tide-hook'])
    expect(values("the Yr's horns")).toEqual([])
  })

  test('a name never spans punctuation it does not have, or a line', () => {
    expect(values('Check the coil. Surge it')).toEqual([])
    expect(values('grab the Tide\nHook')).toEqual([])
    expect(values('Check the Coil, Surge Table next')).toEqual(['systems::coil', 'tables::surge'])
  })

  test("a name's own punctuation is part of it, and dashes are one", () => {
    const names: Term<string>[] = [
      { name: 'Ash', value: 'domains::ash' },
      { name: 'Ash\u2011marked', value: 'cards::ash-marked' },
      { name: 'Lantern & Ash', value: 'items::lantern-and-ash' },
      { name: 'Warden: Ember-Born', value: 'foes::warden-ember-born' },
      { name: 'Will-O’-Wisp', value: 'foes::wisp' }
    ]
    const strict = createTermFinder(() => names, { matchCase: 'always' })
    const found = (text: string): string[] => strict(text).map(t => t.value)
    expect(found('the Ash-marked rogue')).toEqual(['cards::ash-marked'])
    expect(found('the Ash\u2011marked rogue')).toEqual(['cards::ash-marked'])
    expect(found('a Lantern & Ash, then a Warden:  Ember-Born')).toEqual([
      'items::lantern-and-ash',
      'foes::warden-ember-born'
    ])
    expect(found("a Will-O'-Wisp")).toEqual(['foes::wisp'])
    expect(found('Lantern, Ash')).toEqual(['domains::ash'])
    expect(found('the Warden:Ember-Born and the Warden Ember-Born')).toEqual([
      'foes::warden-ember-born'
    ])
    expect(found('the Ash—then run')).toEqual(['domains::ash'])
    expect(found('a Lantern&Ash')).toEqual(['items::lantern-and-ash'])
    expect(found('the Ash - marked it')).toEqual(['domains::ash'])
    expect(strict('a Warden:\u00a0Ember-Born')[0]?.matched).toBe('Warden:\u00a0Ember-Born')
  })

  test('a name as written outranks another name without its punctuation', () => {
    const names: Term<string>[] = [
      { name: 'Warden: Ember', value: 'a' },
      { name: 'Warden Ember', value: 'b' },
      { name: 'Tide\nAnchor', value: 'c' }
    ]
    const find = createTermFinder(() => names)
    expect(find('the Warden Ember').map(t => t.value)).toEqual(['b'])
    expect(find('the Warden: Ember').map(t => t.value)).toEqual(['a'])
    expect(find('drop the tide anchor').map(t => t.value)).toEqual(['c'])
    expect(find('warden: ember').map(t => t.value)).toEqual(['a'])
    expect(createTermFinder(() => names.slice(0, 1))('the warden ember')[0]?.value).toBe('a')
  })

  test('straight and curly apostrophes are the same', () => {
    expect(values("cast warden's vow")).toEqual(['abilities::wardens-vow'])
  })

  test('stops at the maximum', () => {
    const two = createTermFinder(() => glossary, { max: 2 })
    expect(two('Coil, Cover, Tide Hook')).toHaveLength(2)
  })

  test('a lower-case one-word name matches as written', () => {
    const dice = [{ name: 'd6', value: 'dice::d6' }]
    expect(createTermFinder(() => dice, { minLength: 2 })('roll a d6').map(t => t.value)).toEqual([
      'dice::d6'
    ])
    const strict = createTermFinder(() => dice, { minLength: 2, matchCase: 'always' })
    expect(strict('roll a d6').map(t => t.value)).toEqual(['dice::d6'])
  })

  test('matchCase always holds every name to its capitals', () => {
    const strict = createTermFinder(() => glossary, { matchCase: 'always' })
    expect(strict('grab the tide hook').map(t => t.value)).toEqual([])
    expect(strict('grab the Tide Hook').map(t => t.value)).toEqual(['systems::tide-hook'])
  })

  test('builds its index once, on first use', () => {
    let builds = 0
    const lazy = createTermFinder(() => {
      builds++
      return glossary
    })
    expect(builds).toBe(0)
    lazy('Coil')
    lazy('Cover')
    expect(builds).toBe(1)
  })
})
