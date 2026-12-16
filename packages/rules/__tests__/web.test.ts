import { describe, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findHits, formatHit, readPages } from '../src/index'
import { parse } from 'node-html-parser'
import { escapePipes, importWebSrd, unspanTables, webExtract, writeWebExtract } from '../src/web'

const ORIGIN = 'https://srd.example.test'

const page = (title: string, body: string, node?: number): string =>
  `<html><head>${node ? `<link rel="shortlink" href="${ORIGIN}/node/${node}">` : ''}</head><body>` +
  `<h1 class="title">${title}</h1><article><div class="text">${body}</div></article>` +
  '<footer>Not this</footer></body></html>'

const SITE: Record<string, string> = {
  [`${ORIGIN}/basics`]: page(
    'The Basics',
    '<p>Roll <span class="term">dice</span> and read the <a href="/actions">actions</a>,' +
      ' the <a href="https://www.srd.example.test/node/7#clocks">clocks</a>,' +
      ' the <a href="/licence">licence</a>, <a>page 3</a> <a href="https://srd.example.test/about">about</a>, <a href="//elsewhere.test/y">there</a> and <a href="https://elsewhere.test/x">elsewhere</a>.</p>' +
      '<figure><img src="art.png"></figure><p>Long­word.</p>'
  ),
  [`${ORIGIN}/actions`]: page(
    'Actions',
    '<table><tr><th colspan="2">Action</th></tr><tr><td>Hunt</td><td>Track a target.</td></tr><tr><td>d6|d8</td><td><p>One</p><p>Two</p></td></tr></table>',
    7
  )
}

const PAGES = [
  { slug: 'basics', url: `${ORIGIN}/basics` },
  { slug: 'actions', url: `${ORIGIN}/actions` }
]

function options(cache: string, fetched: string[] = []) {
  return {
    pages: PAGES,
    cache,
    select: { title: '.title', body: 'article .text' },
    route: (slug: string) => `/rules/${slug}/`,
    aliases: (document: {
      querySelector(s: string): { getAttribute(n: string): string | undefined } | null
    }) => {
      const node = document.querySelector('link[rel="shortlink"]')?.getAttribute('href')
      const path = node?.match(/node\/\d+$/)?.[0]
      return path ? [path] : []
    },
    rules: {
      term: {
        filter: (node: { nodeName: string; classList: { contains(c: string): boolean } }) =>
          node.nodeName === 'SPAN' && node.classList.contains('term'),
        replacement: (content: string) => `<span class="term">${content}</span>`
      }
    },
    fetch: async (url: string) => {
      fetched.push(url)
      const text = SITE[url]
      return { ok: text !== undefined, status: text ? 200 : 404, text: async () => text ?? '' }
    }
  }
}

describe('importWebSrd', () => {
  test('turns each page into Markdown, numbered in order', async () => {
    const cache = mkdtempSync(join(tmpdir(), 'web-srd-'))
    const fetched: string[] = []
    const pages = await importWebSrd(options(cache, fetched))
    expect(pages.map(p => [p.slug, p.page, p.title])).toEqual([
      ['basics', 1, 'The Basics'],
      ['actions', 2, 'Actions']
    ])
    const [basics, actions] = pages
    expect(basics?.markdown).toBe(
      'Roll <span class="term">dice</span> and read the [actions](/rules/actions/),' +
        ' the [clocks](/rules/actions/#clocks), the licence, page 3 [about](https://srd.example.test/about), [there](https://elsewhere.test/y) and [elsewhere](https://elsewhere.test/x).\n\nLongword.'
    )
    expect(actions?.markdown).toBe(
      '| Action |  |\n| --- | --- |\n| Hunt | Track a target. |\n| d6\\|d8 | One Two |'
    )
    expect(fetched).toHaveLength(2)
    expect(existsSync(join(cache, 'basics.html'))).toBe(true)
  })

  test('reads the cache instead of fetching again', async () => {
    const cache = mkdtempSync(join(tmpdir(), 'web-srd-'))
    await importWebSrd(options(cache))
    const fetched: string[] = []
    await importWebSrd({ ...options(cache, fetched), cached: true })
    expect(fetched).toEqual([])
  })

  test('refuses a page missing from the cache when told to read only the cache', async () => {
    const cache = mkdtempSync(join(tmpdir(), 'web-srd-'))
    await expect(importWebSrd({ ...options(cache), cached: true })).rejects.toThrow(
      'basics: not in'
    )
  })

  test('names a page the site does not serve', async () => {
    const cache = mkdtempSync(join(tmpdir(), 'web-srd-'))
    const pages = [...PAGES, { slug: 'gone', url: `${ORIGIN}/gone` }]
    await expect(importWebSrd({ ...options(cache), pages })).rejects.toThrow(
      `${ORIGIN}/gone answered 404`
    )
  })
})

describe('tables', () => {
  test('escapes every pipe in a cell', () => {
    expect(escapePipes('a|b')).toBe('a\\|b')
    expect(escapePipes('a\\\\|b')).toBe('a\\\\\\|b')
  })

  test('pads row spans and makes a first row of plain cells the heading row', async () => {
    const cache = mkdtempSync(join(tmpdir(), 'web-srd-'))
    const html = page(
      'Spans',
      '<table><tr><td>A</td><td>B</td><td>C</td></tr>' +
        '<tr><td rowspan="2">x</td><td>1</td><td><img src="a.png">2</td></tr>' +
        '<tr><td>3</td><td>4</td></tr></table>'
    )
    const [spans] = await importWebSrd({
      ...options(cache),
      pages: [{ slug: 'spans', url: `${ORIGIN}/spans` }],
      fetch: async () => ({ ok: true, status: 200, text: async () => html })
    })
    expect(spans?.markdown).toBe('| A | B | C |\n| --- | --- | --- |\n| x | 1 | 2 |\n|  | 3 | 4 |')
  })

  test('keeps columns where a row span meets a column span below it', async () => {
    const cache = mkdtempSync(join(tmpdir(), 'web-srd-'))
    const html = page(
      'Mixed',
      '<table><caption>Gear</caption><colgroup><col></colgroup>' +
        '<tr><th>a</th><th>b</th><th rowspan="2">c</th><th>d</th></tr>' +
        '<tr><td colspan="2">w</td><td>e</td></tr></table>'
    )
    const [mixed] = await importWebSrd({
      ...options(cache),
      pages: [{ slug: 'mixed', url: `${ORIGIN}/mixed` }],
      fetch: async () => ({ ok: true, status: 200, text: async () => html })
    })
    expect(mixed?.markdown).toBe(
      '| a | b | c | d |\n| --- | --- | --- | --- |\n| w |  |  | e |\n\nGear'
    )
  })

  test('drops empty tables and code, and leaves nested tables their own rows', async () => {
    const cache = mkdtempSync(join(tmpdir(), 'web-srd-'))
    const html = page(
      'Odd',
      '<table></table><script>var x = 1</script><style>p{}</style>' +
        '<table><tr><th>a</th><th>b</th></tr>' +
        '<tr><td rowspan="2">x</td><td><table><tr><td>i</td></tr><tr><td>j</td></tr></table></td></tr>' +
        '<tr><td>y</td></tr></table>'
    )
    const [odd] = await importWebSrd({
      ...options(cache),
      pages: [{ slug: 'odd', url: `${ORIGIN}/odd` }],
      fetch: async () => ({ ok: true, status: 200, text: async () => html })
    })
    expect(odd?.markdown).not.toContain('var x')
    expect(odd?.text).not.toContain('var x')
    expect(odd?.markdown).toEndWith('|  | y |')
  })

  test('pads the spans of a table nested in a cell its own row rebuilds', () => {
    const body = parse(
      '<table><tr><td colspan="2"><table><tr><td rowspan="2">i</td><td>j</td></tr>' +
        '<tr><td>k</td></tr></table></td></tr><tr><td>a</td><td>b</td></tr></table>'
    )
    unspanTables(body)
    const inner = body.querySelectorAll('table')[1]
    expect(inner?.querySelectorAll('tr').map(r => r.querySelectorAll('td').length)).toEqual([2, 2])
  })

  test('refuses two pages with one slug', async () => {
    const cache = mkdtempSync(join(tmpdir(), 'web-srd-'))
    const pages = [...PAGES, { slug: 'Basics', url: `${ORIGIN}/other` }]
    await expect(importWebSrd({ ...options(cache), pages })).rejects.toThrow(
      'Basics: two pages share this slug'
    )
  })

  test('refuses a slug that is not one plain name', async () => {
    const cache = mkdtempSync(join(tmpdir(), 'web-srd-'))
    await expect(
      importWebSrd({ ...options(cache), pages: [{ slug: 'a/b', url: `${ORIGIN}/a/b` }] })
    ).rejects.toThrow('a/b: a page slug names its cache file')
  })
})

describe('links', () => {
  const SUB = 'https://host.example.test/srd'
  const sub = (cache: string) => ({
    ...options(cache),
    pages: [
      { slug: 'one', url: `${SUB}/one` },
      { slug: 'two', url: `${SUB}/two` }
    ],
    aliases: () => [],
    fetch: async (url: string) => ({
      ok: true,
      status: 200,
      text: async () =>
        page(
          url.endsWith('one') ? 'One' : 'Two',
          '<p><a href="two">Two</a>, <a class="x" href="one">self</a></p>'
        )
    })
  })

  test('reads a relative link against the page it is on', async () => {
    const pages = await importWebSrd(sub(mkdtempSync(join(tmpdir(), 'web-srd-'))))
    expect(pages[0]?.markdown).toBe('[Two](/rules/two/), [self](/rules/one/)')
  })

  test('tells pages apart by their query', async () => {
    const wiki = 'https://wiki.example.test/index.php'
    const pages = await importWebSrd({
      ...options(mkdtempSync(join(tmpdir(), 'web-srd-'))),
      pages: [
        { slug: 'combat', url: `${wiki}?title=Combat` },
        { slug: 'magic', url: `${wiki}?title=Magic` }
      ],
      aliases: () => [],
      fetch: async () => ({
        ok: true,
        status: 200,
        text: async () => page('Page', '<p><a href="index.php?title=Combat">Combat</a></p>')
      })
    })
    expect(pages[1]?.markdown).toBe('[Combat](/rules/combat/)')
  })

  test("lets a site's own rule win over the kit's link rule", async () => {
    const base = sub(mkdtempSync(join(tmpdir(), 'web-srd-')))
    const pages = await importWebSrd({
      ...base,
      rules: {
        own: {
          filter: node => node.nodeName === 'A' && node.classList.contains('x'),
          replacement: content => `<${content}>`
        }
      }
    })
    expect(pages[0]?.markdown).toBe('[Two](/rules/two/), <self>')
  })
})

describe('the web extract', () => {
  test('cites each web page as a page, so find works as it does on a PDF', async () => {
    const cache = mkdtempSync(join(tmpdir(), 'web-srd-'))
    const pages = await importWebSrd(options(cache))
    const dir = mkdtempSync(join(tmpdir(), 'web-extract-'))
    const file = writeWebExtract(dir, 'SRD', pages)
    expect(readFileSync(file, 'utf8')).toBe(webExtract(pages))
    expect([...readPages(file).keys()]).toEqual([1, 2])
    const hits = findHits([{ label: 'SRD', text: webExtract(pages) }], 'track a target')
    expect(hits.map(formatHit)[0]).toStartWith('SRD p.2:')
    // Plain text: no link or tag syntax sits between the words.
    const linked = findHits(
      [{ label: 'SRD', text: webExtract(pages) }],
      'read the actions, the clocks'
    )
    expect(linked.map(formatHit)[0]).toStartWith('SRD p.1:')
  })
})
