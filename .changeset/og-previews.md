---
'@kithtown/astro': minor
'kithtown': minor
---

`@kithtown/astro/og` draws a site's link preview images ahead, at build: `linkPreviews({ list, template })` hands the integration every image, drawn with Satori and resvg in Node from the site's own template (`h`, `img`, `dataUri`, `packageFile`, `tint`). `satori` and `@resvg/resvg-js` are optional peers.
