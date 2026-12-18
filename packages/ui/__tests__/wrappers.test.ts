import { expect, test } from 'bun:test'
import { memberCampaign } from '../src/react/campaign-card'
import { staleWrappers } from '../scripts/wrappers'

test('the React, Vue, Astro and Svelte wrappers are written from elements.json (bun scripts/wrappers.ts)', async () => {
  expect(await staleWrappers()).toEqual([])
})

test('a wrapper passes on the helpers its element made for it', () => {
  expect(typeof memberCampaign).toBe('function')
})
