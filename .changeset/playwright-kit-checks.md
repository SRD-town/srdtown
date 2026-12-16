---
'@kithtown/gates': minor
---

`@kithtown/gates/playwright` (`kithtown/gates/playwright`): the kit's half of a site's Playwright specs, beside the generic preset in `jrvs-works-ci/playwright`. `kitSettled(page)` waits until an Astro page is what a reader sees (eager and on-screen islands mounted, no loading skeleton, nothing `aria-busy`), for `scanPages({ settled: kitSettled })` or any spec. `needlessScroll(page)` measures the No needless scrolling rule: a page scrolls only when its content demands it, and its footer sits in the flow at the foot of a short page, never fixed or sticky.
