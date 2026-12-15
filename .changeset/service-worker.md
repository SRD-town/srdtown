---
'@kithtown/astro': minor
---

`@kithtown/astro/sw`: a site's offline service worker (Duality Town's, made general). `serviceWorkerSource({ site, config, strategyFor })` writes `/sw.js`: pages network-first with the last-seen copy offline, hashed files cache-first, data refreshed behind the cache, every cache named for the site's `prefix`.
