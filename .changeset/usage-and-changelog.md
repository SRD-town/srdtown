---
"@kithtown/worker": minor
"@kithtown/astro": minor
"kithtown": minor
---

Two new entries. `@kithtown/worker/usage` (and `/usage/browser`) counts which parts of a site get used, with no cookie, address, account, query or hash: page views and named events as Workers Analytics Engine points, ids taken out of each route, nothing sent when the browser asks not to be tracked. `@kithtown/astro/changelog` reads a site's changelog from `main`'s history at build time (`readChangelog`, `changelogFromLog`, by the day each change reached main) and writes its Atom feed (`changelogFeed`).
