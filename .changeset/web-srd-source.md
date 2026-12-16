---
'@kithtown/core': minor
'@kithtown/rules': minor
'kithtown': minor
---

A web SRD is a rules source. `GameConfig.rules` takes `{ web }` (an SRD of open web pages, checked as a URL) beside a private rules repo, with `isWebRules` to tell them apart. The new `@kithtown/rules/web` (`kithtown/rules/web`) imports one: `importWebSrd` fetches each page once into a cache and turns its text into Markdown (art left out, links between pages pointed at the site's own routes), and `writeWebExtract` writes the page-marked extract `kithtown-rules find` searches. Its HTML and Markdown libraries are optional peers, loaded only by that subpath.
