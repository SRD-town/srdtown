# @kithtown/api

An SRD site's public API, as file bodies and answers its framework serves. No game text lives here.

- `GET /api/info.json`: `apiInfo` (built from the site's `GameConfig`), `infoResponse` (CORS-open, cached a minute), and for the other side `readInfo`, `parseApiInfo` and `isCompatible`. `kithtown.compat` (`COMPAT_VERSION`) is the family's contract version: additive is minor, a removal is major, so Kith, Vellum and jrvs.works can refuse a mismatch instead of failing silently.
- The dataset API (`/api/v<N>/`): `datasetPath`, `datasetUrls` (root-relative for a `site` of `''`), `datasetManifest` (every collection with its item count, URLs and a SHA-256 of its data), or `datasetManifestWith(input, sha256HexSync)` in one pass, with `sha256HexSync` from `@kithtown/api/node` (build time only, never a Worker), `withSchemaId` (points a generated schema's `$id` at its URL and changes nothing else), and `jsonFile` and `jsonResponse`, which take `{ indent, newline }` so a site's published bytes do not move when it adopts them.
- `llmsTxt`: `/llms.txt` in the llmstxt.org shape.

```ts
import { apiInfo, INFO_PATH, infoResponse } from '@kithtown/api'

const info = apiInfo({ site: 'https://lantern.example', name: 'Lantern', game, api: { version: 1, path: '/api/v1' } })
if (url.pathname === INFO_PATH) return infoResponse(request, info)
```

- `@kithtown/api/mcp`: the site's hosted connector at `/mcp`, a stateless Model Context Protocol server (Streamable HTTP, one JSON answer per POST) that a Claude custom connector points at. `siteMcp({ name, version, site, licence, dataset, rules, page, game })` answers with tools `collections`, `search`, `lookup`, `rules` (only the collections the site names) and `roll` (`@randsum/roller`), plus `roll_game` when the site hands in its `@randsum/games` roll. It reads only the site's own dataset, so it says only what the site already publishes; `datasetFromApi({ fetch: env.ASSETS.fetch, index })` reads that from the dataset API files.

```ts
import { datasetFromApi, MCP_PATH, siteMcp } from '@kithtown/api/mcp'

const mcp = siteMcp({ name: 'Lantern', version, site, licence, rules: ['rules'], dataset: datasetFromApi({ fetch: u => env.ASSETS.fetch(u), index: `${site}/api/v1/index.json` }) })
if (url.pathname === MCP_PATH) return mcp(request)
```

MIT. Part of [Kith.town](https://dev.kith.town).
