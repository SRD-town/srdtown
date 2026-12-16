import { describe, expect, test } from 'bun:test'
import {
  isLicenceTicked,
  isPackListed,
  licenceTickText,
  PACK_REFUSALS,
  type PackMeta,
  packListingRefusals,
  REPORT_REASON_MAX,
  reportReason,
  untickedLicence
} from '@kithtown/core'

const pack = (over: Partial<PackMeta> = {}): PackMeta => ({
  id: 'p-1',
  name: 'Lantern Wardens',
  author: 'Wick',
  licence: { licence: 'CC BY 4.0', tickedAt: 1 },
  ...over
})

describe('licence tick', () => {
  test('a tick needs a licence and a time', () => {
    expect(isLicenceTicked({ licence: 'CC BY 4.0', tickedAt: 5 })).toBe(true)
    expect(isLicenceTicked({ licence: '  ', tickedAt: 5 })).toBe(false)
    expect(isLicenceTicked(untickedLicence('CC BY 4.0'))).toBe(false)
  })

  test('the words name the licence when there is one', () => {
    expect(licenceTickText(' CC0 1.0 ')).toBe(
      'I made this, or have the right to share it, under CC0 1.0.'
    )
    expect(licenceTickText('')).toBe('I made this, or have the right to share it.')
  })
})

describe('listing', () => {
  test('a shared, named, credited, ticked pack may be listed', () => {
    expect(packListingRefusals(pack(), 'link')).toEqual([])
  })

  test('every refusal, in the order a maker fixes them, each with words', () => {
    const blank = pack({ name: ' ', author: '', licence: untickedLicence() })
    const refusals = packListingRefusals(blank, 'game')
    expect(refusals).toEqual(['not-shared', 'no-name', 'no-author', 'no-licence', 'unticked'])
    for (const refusal of refusals) expect(PACK_REFUSALS[refusal].length).toBeGreaterThan(0)
  })

  test('listed needs the opt-in and no takedown', () => {
    const args = { pack: pack(), visibility: 'link' as const, optedIn: true, hidden: false }
    expect(isPackListed(args)).toBe(true)
    expect(isPackListed({ ...args, optedIn: false })).toBe(false)
    expect(isPackListed({ ...args, hidden: true })).toBe(false)
    expect(isPackListed({ ...args, visibility: 'private' })).toBe(false)
  })
})

describe('report reasons', () => {
  test('trimmed, never empty, never too long', () => {
    expect(reportReason('  stolen art ')).toEqual({ reason: 'stolen art' })
    expect(reportReason('   ')).toEqual({ refusal: 'empty' })
    expect(reportReason('x'.repeat(REPORT_REASON_MAX + 1))).toEqual({ refusal: 'too-long' })
    expect(reportReason('abcd', 3)).toEqual({ refusal: 'too-long' })
  })
})
