import { expect, test } from 'bun:test'
import { tidyChangelog } from './tidy-changelogs'

const before = `# @srdtown/api

## 2.3.0

### Patch Changes

- Updated dependencies []:
  - @kithtown/core@2.3.0

## 2.2.0

No changes in this release.

## 2.1.0

### Minor Changes

- [#1](https://example.test/1) A real change.

### Patch Changes

- Updated dependencies []:
  - @kithtown/core@2.1.0

## 2.0.1

### Patch Changes

- Updated dependencies [[\`abc\`](https://example.test/abc)]:
  - @kithtown/core@2.0.1
`

test('drops the older sections the fixed group leaves empty, and names the package', () => {
  expect(tidyChangelog(before, '@kithtown/api')).toBe(`# @kithtown/api

## 2.3.0

### Patch Changes

- Updated dependencies []:
  - @kithtown/core@2.3.0

## 2.1.0

### Minor Changes

- [#1](https://example.test/1) A real change.

### Patch Changes

- Updated dependencies []:
  - @kithtown/core@2.1.0

## 2.0.1

### Patch Changes

- Updated dependencies [[\`abc\`](https://example.test/abc)]:
  - @kithtown/core@2.0.1
`)
})

test('leaves a tidy changelog as it is', () => {
  const tidy = tidyChangelog(before, '@kithtown/api')
  expect(tidyChangelog(tidy, '@kithtown/api')).toBe(tidy)
})
