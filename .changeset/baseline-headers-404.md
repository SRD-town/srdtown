---
'@kithtown/astro': minor
'@kithtown/worker': minor
---

Baseline response headers and the 404 page for every site. `kithtown({ headers: true })` puts the family's baseline (HSTS, nosniff, frame DENY, referrer and permissions policies) in front of the site's own `_headers`, whose CSP stays its own; `withBaseline` from `@kithtown/astro/headers` does the same for a build that isn't Astro's. `refuse: { notFound: true }` refuses a build with no `404.html`, and `@kithtown/worker`'s `notFoundPage` answers a Worker's miss with that page, a 404 status and no cache.
