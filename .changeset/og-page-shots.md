---
'@kithtown/astro': minor
'kithtown': minor
---

`pageShots` in `@kithtown/astro/og` draws previews by photographing the site's own pages at build, for a look Satori can't draw. A `previews` renderer that sets `pages: true` gets the build served on a local port while it draws (`render(preview, { url })`, the site's root with its base; the dev server's in dev), and `close()` once every preview is drawn. `serveDir` is exported for builds that aren't Astro's.
