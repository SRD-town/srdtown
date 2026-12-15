import { describe, expect, test } from 'bun:test'
import {
  BASELINE_HEADERS,
  baselineWith,
  ruleCount,
  siteWideHeaders,
  withBaseline
} from '../src/headers'

describe('withBaseline', () => {
  test('a site with no _headers gets the baseline alone', () => {
    const text = withBaseline('')
    expect(text.split('\n').filter(line => line.startsWith('  '))).toEqual(
      Object.entries(BASELINE_HEADERS).map(([name, value]) => `  ${name}: ${value}`)
    )
    expect(text).toContain('\n/*\n')
    expect(text.endsWith('\n')).toBe(true)
  })

  test("keeps the site's text after the baseline, as it is", () => {
    const own =
      "# mine\n/*\n  Content-Security-Policy: default-src 'self'\n\n/api/*\n  Access-Control-Allow-Origin: *\n"
    const text = withBaseline(own)
    expect(text.endsWith(own)).toBe(true)
    expect(text.indexOf('X-Content-Type-Options')).toBeLessThan(text.indexOf('# mine'))
  })

  test("leaves a header the site's own /* rule sets to the site", () => {
    const own = '/*\n  x-frame-options: SAMEORIGIN\n'
    const text = withBaseline(own)
    expect(text.match(/x-frame-options/gi)).toHaveLength(1)
    expect(text).toContain('X-Content-Type-Options: nosniff')
  })

  test('a narrower rule that sets a baseline header detaches the baseline first', () => {
    const own = '/app/*\n  Permissions-Policy: camera=(self)\n  X-Robots-Tag: noindex\n'
    expect(withBaseline(own)).toContain(
      '/app/*\n  ! Permissions-Policy\n  Permissions-Policy: camera=(self)\n'
    )
  })

  test("a later rule overlapping the site's own earlier one still joins it", () => {
    const own =
      '/app/*\n  Permissions-Policy: camera=(self)\n\n/app/admin/*\n  Permissions-Policy: microphone=(self)\n\n/embed/*\n  Permissions-Policy: fullscreen=*\n'
    const text = withBaseline(own)
    expect(text.match(/! Permissions-Policy/g)).toHaveLength(2)
    expect(text).toContain('/app/admin/*\n  Permissions-Policy: microphone=(self)')
    expect(text).toContain('/embed/*\n  ! Permissions-Policy\n')
  })

  test('counts rules and the site-wide names', () => {
    const own = '# c\n/*\n  X-A: 1\n/b\n  X-B: 2\n'
    expect(ruleCount(own)).toBe(2)
    expect(ruleCount(withBaseline(own))).toBe(3)
    expect([...siteWideHeaders(own)]).toEqual(['x-a'])
  })

  test('a rule that already detaches it is left alone', () => {
    const own = '/embed/*\n  ! X-Frame-Options\n  Content-Security-Policy: frame-ancestors *\n'
    const text = withBaseline(own)
    expect(text.match(/! X-Frame-Options/g)).toHaveLength(1)
  })

  test('changes: false leaves a header out, a string replaces it, a new name adds one', () => {
    expect(
      baselineWith({ 'Permissions-Policy': false, 'X-Frame-Options': 'SAMEORIGIN', 'X-Extra': 'y' })
    ).toEqual({
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Extra': 'y'
    })
  })

  test('a header left out is not detached in narrower rules', () => {
    const own = '/app/*\n  Permissions-Policy: camera=(self)\n'
    expect(withBaseline(own, { 'Permissions-Policy': false })).not.toContain('!')
  })

  test('nothing to add returns the file unchanged', () => {
    const own = `/*\n${Object.entries(BASELINE_HEADERS)
      .map(([name, value]) => `  ${name}: ${value}`)
      .join('\n')}\n`
    expect(withBaseline(own)).toBe(own)
  })
})
