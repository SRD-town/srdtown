import { expect, test } from 'bun:test'
import { staleWrappers } from '../scripts/wrappers'

test('the React, Vue, Astro and Svelte wrappers are written from elements.json (bun scripts/wrappers.ts)', async () => {
  expect(await staleWrappers()).toEqual([])
})
