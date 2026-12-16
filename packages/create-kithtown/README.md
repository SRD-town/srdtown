# create-kithtown

Start a new [Kith.town](https://dev.kith.town) game site:

```bash
bun create kithtown moves.town
bun create kithtown my-site --domain moves.town --name "Moves Town"
```

It writes an Astro site on `kithtown`, pinned to the same version as this package, with:

- the three top sections every Kith.town game site has, Reference, Build and Campaigns;
- the kit's page shell and footer, so a short page fits the screen with the footer at its foot, and the footer carries the Kith.town and JRVS.works stamps;
- `kithtown/astro`'s llms.txt, sitemap, baseline security headers and build refusals;
- a `wrangler.jsonc` for Workers Static Assets on the domain.

The folder's name is the domain unless `--domain` says otherwise, and the display name is the domain unless `--name` does. It refuses a folder that already holds anything.

MIT. Part of [Kith.town](https://dev.kith.town).
