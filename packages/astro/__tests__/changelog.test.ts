import { describe, expect, test } from 'bun:test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { changelogFeed, changelogFromLog, changelogItemHtml, readChangelog } from '../src/changelog'

const REPO = 'https://github.com/example/site'

const LOG = [
  '2026-12-16\tfeat(web): a share dialog (#12)',
  '2026-12-16\tchore(deps): bump things (#13)',
  '2026-12-15\tfix(bot): a bot fix (#11)',
  '2026-12-16\tfix(web,srd): a later commit from an older branch (#10)',
  '2026-12-14\tperf(srd)!: faster search',
  '2026-12-14\tfeat: an unscoped feature (#9)',
  '2026-12-13\tdocs(web): words (#8)'
].join('\n')

describe('changelogFromLog', () => {
  test('keeps feat, fix and perf under the site scopes, one entry per day, newest first', () => {
    expect(changelogFromLog(LOG, { scopes: ['web', 'srd'], repo: REPO })).toEqual([
      {
        date: '2026-12-16',
        items: [
          `a share dialog ([#12](${REPO}/pull/12))`,
          `a later commit from an older branch ([#10](${REPO}/pull/10))`
        ]
      },
      { date: '2026-12-14', items: ['faster search'] }
    ])
  })

  test('without scopes, every scope and unscoped titles count', () => {
    const entries = changelogFromLog(LOG)
    expect(entries.map(e => e.date)).toEqual(['2026-12-16', '2026-12-15', '2026-12-14'])
    expect(entries[2]?.items).toEqual(['faster search', 'an unscoped feature'])
  })

  test('without a repo, the pull request number is dropped rather than left unlinked', () => {
    expect(changelogFromLog('2026-12-16\tfeat(web): x (#1)', { scopes: ['web'] })).toEqual([
      { date: '2026-12-16', items: ['x'] }
    ])
  })

  test('types narrows the kinds', () => {
    expect(changelogFromLog(LOG, { types: ['perf'] })).toEqual([
      { date: '2026-12-14', items: ['faster search'] }
    ])
  })
})

test('with times, each day carries its latest change, and the feed says so', () => {
  const entries = changelogFromLog(
    [
      '2026-12-16T18:00:00-05:00\tfix(web): b (#2)',
      '2026-12-16T09:00:00-05:00\tfeat(web): a (#1)'
    ].join('\n'),
    { scopes: ['web'] }
  )
  expect(entries).toEqual([
    { date: '2026-12-16', items: ['b', 'a'], updated: '2026-12-16T23:00:00.000Z' }
  ])
  const feed = changelogFeed(entries, { site: 'https://x.town', title: 't', author: 'a' })
  expect(feed.match(/<updated>2026-12-16T23:00:00.000Z<\/updated>/g)).toHaveLength(2)
})

test('a time is read as UTC: its day and updated agree across time zones', () => {
  const entries = changelogFromLog(
    ['2026-12-16T01:00:00+00:00\tfeat(web): b', '2026-12-15T23:30:00-08:00\tfeat(web): a'].join(
      '\n'
    )
  )
  expect(entries).toEqual([
    { date: '2026-12-16', items: ['b', 'a'], updated: '2026-12-16T07:30:00.000Z' }
  ])
})

test('readChangelog answers an empty list outside a repository', () => {
  expect(readChangelog(mkdtempSync(join(tmpdir(), 'changelog-')))).toEqual([])
})

test('readChangelog reads this repository', () => {
  expect(Array.isArray(readChangelog(import.meta.dir))).toBe(true)
})

describe('changelogFeed', () => {
  test('one Atom entry a day, linking its heading, items escaped', () => {
    const feed = changelogFeed(
      [{ date: '2026-12-16', items: [`a <b> & c ([#1](${REPO}/pull/1))`] }],
      { site: 'https://example.town', title: 'Changelog · Example', author: 'Example' }
    )
    expect(feed).toStartWith('<?xml version="1.0" encoding="utf-8"?>')
    expect(feed).toContain('<id>https://example.town/changelog/</id>')
    expect(feed).toContain('href="https://example.town/changelog.xml"')
    expect(feed).toContain('<updated>2026-12-16T00:00:00Z</updated>')
    expect(feed).toContain('<link href="https://example.town/changelog/#2026-12-16"/>')
    expect(feed).toContain('a &amp;lt;b&amp;gt; &amp;amp; c')
    expect(feed).not.toContain('<subtitle>')
  })

  test('an empty changelog is still a valid feed', () => {
    expect(changelogFeed([], { site: 'https://x.town', title: 't', author: 'a' })).toContain(
      '<updated>1970-01-01T00:00:00Z</updated>'
    )
  })
})

test('changelogItemHtml links https links and escapes the rest', () => {
  expect(changelogItemHtml('a < b ([#1](https://x/pull/1)) [no](javascript:x)')).toBe(
    'a &lt; b (<a href="https://x/pull/1">#1</a>) [no](javascript:x)'
  )
})
