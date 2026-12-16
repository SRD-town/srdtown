---
'@kithtown/astro': minor
---

The service worker (`@kithtown/astro/sw`) can precache a build's every hashed file (`config.precache`, listed by the new `precacheFiles(dir)`), failing the install if one is missing, and can hold a new build's worker while a tab is open in one of the site's apps (`config.holdWhile`) until a page posts `{ type: 'skip-waiting' }`.
