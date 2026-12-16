# {{name}}

A tabletop game site built on [Kith.town](https://dev.kith.town): an Astro static build served by the `{{worker}}` Cloudflare Worker at https://{{domain}}.

## Fill in first

1. `src/llms.ts`, `src/pages/license.astro` and the footer note in `src/layouts/Base.astro`: whose game this is and the licence its rules text is used under.
2. `src/styles/global.css`: the site's colours and fonts, as `--st-*` roles over the Sage theme.
3. `src/pages/index.astro`: what the game is, in a sentence or two.
4. `public/favicon.svg`: the site's mark.

## Develop

```bash
bun install
bun run dev        # the Astro dev server
bun run build      # the static site, into dist/
```

Every site has three top sections, in this order: Reference (`/rules/`), Build (`/build/`) and Campaigns (`/campaigns/`). No page scrolls unless its content needs it: the kit's page shell keeps the footer at the foot of a short page, in the flow, never fixed.
