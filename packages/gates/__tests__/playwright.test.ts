import { describe, expect, test } from 'bun:test'
import {
  type IslandState,
  needlessScrollFindings,
  type ScrollState,
  unsettledReason
} from '../src/playwright'

const island = (over: Partial<IslandState> = {}): IslandState => ({
  client: 'load',
  component: 'Nav',
  ssr: false,
  standin: false,
  skipped: false,
  onScreen: true,
  mediaMatches: true,
  ...over
})
const settled = { ready: true, islands: [], skeleton: false, busy: false }

describe('unsettledReason', () => {
  test('a settled page', () => {
    expect(unsettledReason({ ...settled, islands: [island()] })).toBe('')
  })

  test('loading, unmounted islands, skeletons, busy regions', () => {
    expect(unsettledReason({ ...settled, ready: false })).toBe('the document is still loading')
    expect(unsettledReason({ ...settled, islands: [island({ ssr: true })] })).toBe(
      'unmounted island(s): Nav'
    )
    expect(
      unsettledReason({ ...settled, islands: [island({ standin: true, component: 'Sheet' })] })
    ).toBe('unmounted island(s): Sheet')
    expect(unsettledReason({ ...settled, skeleton: true })).toBe(
      'a loading skeleton is still showing'
    )
    expect(unsettledReason({ ...settled, busy: true })).toBe('a region is still busy')
  })

  test('islands whose condition holds are waited on', () => {
    for (const client of ['load', 'idle', 'only', 'visible', 'media'])
      expect(unsettledReason({ ...settled, islands: [island({ ssr: true, client })] })).toBe(
        'unmounted island(s): Nav'
      )
  })

  test('islands a reader has not reached yet are not waited on', () => {
    const waitingOn = [
      island({ ssr: true, client: 'interaction' }),
      island({ ssr: true, client: 'visible', onScreen: false }),
      island({ ssr: true, skipped: true }),
      island({ ssr: true, client: 'media', mediaMatches: false }),
      island({ ssr: true, client: 'custom' })
    ]
    expect(unsettledReason({ ...settled, islands: waitingOn })).toBe('')
  })
})

describe('needlessScrollFindings', () => {
  const short: ScrollState = {
    viewportHeight: 800,
    scrollHeight: 800,
    footer: { position: 'static', bottom: 800 },
    mainSlack: 300
  }

  test('a short page with its footer at the foot holds', () => {
    expect(needlessScrollFindings(short)).toEqual([])
  })

  test('a long page whose content fills main holds', () => {
    expect(
      needlessScrollFindings({
        ...short,
        scrollHeight: 2400,
        footer: { position: 'static', bottom: 2400 },
        mainSlack: 0
      })
    ).toEqual([])
  })

  test('main stretched past its content makes the page scroll', () => {
    expect(needlessScrollFindings({ ...short, scrollHeight: 900, mainSlack: 120 })).toEqual([
      'the page scrolls 100px but main is 120px taller than its content'
    ])
  })

  test('a short page whose footer floats above the foot', () => {
    expect(
      needlessScrollFindings({ ...short, footer: { position: 'static', bottom: 600 } })
    ).toEqual(["a short page's footer ends at 600px, not the foot of the screen (800px)"])
  })

  test('a fixed or sticky footer', () => {
    expect(
      needlessScrollFindings({ ...short, footer: { position: 'fixed', bottom: 800 } })
    ).toEqual(['the footer is fixed: it belongs in the flow'])
  })

  test('no footer, no footer findings', () => {
    expect(needlessScrollFindings({ ...short, footer: null })).toEqual([])
  })
})
