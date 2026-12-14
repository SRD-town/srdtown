# SRD.town

The TypeScript framework for putting a tabletop game's rules on the web: cited pages, data checks, a Cloudflare Workers server, a Discord bot and themeable web components. One install, `bun add srdtown`, brings all of it; each piece is also its own `@srdtown/*` package. Showcase and docs: [srd.town](https://srd.town).

SRD.town holds code only: never game text, art or rules. Each site brings its own game config, schemas, pages and theme; the framework brings the rest.

## Built on SRD.town

| Site | What it is | Runs on |
| --- | --- | --- |
| [SalvageUnion.io](https://salvageunion.io) | The Salvage Union SRD as cited pages, a JSON API, a character builder and game manager, and a Discord bot | `srdtown`: ui, astro, worker, api, bot, core, rules, gates |
| [Duality.town](https://duality.town) | A searchable, linkable reference for the Daggerheart SRD | `srdtown`: ui, astro, worker, api, bot, core, rules, gates |
| [Kith.town](https://kith.town) | Campaigns and game days for a group, shown in Discord ([`apps/kith`](apps/kith), here); its API ships as `@srdtown/kith` | `@srdtown/ui` |
| [Vellum](https://vellumhud.com) | A character HUD for the table | `@srdtown/ui` |
| [RANDSUM](https://randsum.dev) | Dice notation and rollers; `@randsum/ui` extends `@srdtown/ui` | `@srdtown/ui` |

`@srdtown/ui`'s footer carries the SRD.town and JRVS.works stamps; a site that rolls dice (SalvageUnion.io, Duality.town, srd.town) adds Rolls by RANDSUM from `@randsum/ui` before them.

## Packages

| Package | What it is | Status |
| --- | --- | --- |
| [`srdtown`](packages/srdtown) | The whole framework in one install: every package below as a subpath (`srdtown/ui/button`), plus the `srdtown` command | new |
| [`@srdtown/core`](packages/core) | Source citations, slugs, the game config contract, the game registry, dataset checks, editions and errata | 0.1 |
| [`@srdtown/bot`](packages/bot) | Discord bot plumbing on `@randsum/discord`: component ids, the /bot page's command list and sample replies, dice, term lookup | new |
| [`@srdtown/rules`](packages/rules) | The private rules text: extract it, find a rule with its page, and check a site's data against it | new |
| [`@srdtown/gates`](packages/gates) | The check runner: one registry for `check`, pre-push and CI, scan floors, rule sets, and the kit's hygiene gates | new |
| [`@srdtown/api`](packages/api) | `/api/info.json` and the compat contract, the dataset API files, llms.txt | new |
| [`@srdtown/worker`](packages/worker) | The server half of a site: Discord sign-in, D1 helpers and a test harness, backups and share links, live tables, error reporting | new |
| [`@srdtown/astro`](packages/astro) | The Astro integration: `/api/info.json`, llms.txt and dataset files, link previews, the sitemap, redirects, build refusals and page heads | new |
| [`@srdtown/kith`](packages/kith) | Kith's `/v1` API for other products: its OpenAPI file, the type of every answer, and a typed client | new |
| [`@srdtown/ui`](packages/ui) | The shared UI as Lit web components with React, Vue and Astro wrappers and Svelte types, themed per site through `--st-*` roles; the Sage theme | new |

`@srdtown/kith` grows in Stage 2 into the whole Kith table integration (the gateway and managed tables).

Every package shares one version, so a site never mixes them. A site that uses most of the framework installs `srdtown`; one that needs a single piece (Vellum takes only the UI) installs that package.

## The agent plugin

[`plugins/srdtown`](plugins/srdtown) is the Claude Code plugin every JRVS.works repo enables: shared subagents (rules lookup, gate fixer, design reviewer), skills (open a PR, stack PRs, site operations) and hooks (install on session start, guard generated files, typecheck after an edit). It ships from this repo's marketplace, not npm: `/plugin install srdtown --marketplace SRD-town/srdtown`, or the two settings keys in its README.

## srd.town

[`apps/site`](apps/site) is srd.town, built on the framework itself: one Astro page whose every element is `@srdtown/ui` in the Sage theme, with the sites built on SRD.town, every package (its README opens in place) and a live gallery of the UI. It is private and never published to npm. `bun run site:dev` serves it; `bun run check` builds it; a green CI on main deploys it to srd.town (`.github/workflows/deploy-site.yml`).

[`apps/kith`](apps/kith) is Kith, the campaign hub at kith.town: a Cloudflare Worker with its site (`web/`) and its CMS (`cms/`). It is private to this repo, never published. `bun run kith:dev` serves it; `bun run kith:check` checks it; a green CI on main deploys it when anything since its last deploy touches it (`.github/workflows/deploy-kith.yml`).

## Develop

```bash
bun install
bun run check      # Biome, build, typecheck, tests, the srd.town build
bun run changeset  # describe a change to a published package
```

Releases are automatic: merging a changeset opens a version PR, and merging that publishes to npm through trusted publishing.

## Licence

MIT. See [LICENSE](LICENSE).
