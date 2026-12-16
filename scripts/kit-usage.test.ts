import { expect, test } from 'bun:test'
import { subpathPieces, uiPieces, unusedPieces } from './kit-usage'

test('subpathPieces leaves out the root, package.json, assets and UI', () => {
  expect(
    subpathPieces([
      '.',
      './package.json',
      './worker/usage',
      './ui/button',
      './astro/Head.astro',
      './client/openapi.json'
    ]).map(p => p.name)
  ).toEqual(['worker/usage'])
})

test('uiPieces is one per element module', () => {
  expect(
    uiPieces(['button.ts', 'index.ts', 'ssr.ts', 'svelte.ts', 'react', 'share.ts']).map(p => p.name)
  ).toEqual(['ui/button', 'ui/share'])
})

test('a piece is used through any of its entries or its tag', () => {
  const pieces = [
    ...subpathPieces(['./worker/usage', './worker/feedback']),
    ...uiPieces(['button.ts', 'share.ts', 'grid.ts'])
  ]
  const sources = [
    "import { feedbackDesk } from 'kithtown/worker/feedback'",
    "import { Button } from 'kithtown/ui/react/button'",
    '<st-share open></st-share>'
  ]
  expect(unusedPieces(pieces, sources)).toEqual(['worker/usage', 'ui/grid'])
})

test('a longer name is not a use of a shorter one', () => {
  expect(unusedPieces(uiPieces(['sheet.ts']), ["import 'kithtown/ui/sheet-columns'"])).toEqual([
    'ui/sheet'
  ])
})

test("another library's ui path is not a use of the kit's", () => {
  expect(
    unusedPieces(uiPieces(['button.ts']), ["import { Button } from '@/components/ui/button'"])
  ).toEqual(['ui/button'])
  expect(unusedPieces(uiPieces(['button.ts']), ["import '@kithtown/ui/react/button'"])).toEqual([])
})
