import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createWorker as randsumWorker } from '@randsum/discord'
import { createWorker } from '../src/index'

test('the root names each @randsum/discord export it passes on, never `export *`', () => {
  const source = readFileSync(join(import.meta.dir, '../src/index.ts'), 'utf8')
  expect(source).not.toMatch(/export \* from/)
  expect(createWorker).toBe(randsumWorker)
})
