# create-kithtown

Start a new game site on [the Kith Framework](https://dev.kith.town):

```bash
bun create kithtown moves.town
bun create kithtown my-site --domain moves.town --name "Moves Town"
bun create kithtown moves.town --rules-repo moves-rules
```

It writes an Astro site on `kithtown`, pinned to the same version as this package, with:

- the three top sections every Kith Framework game site has, Reference, Build and Campaigns;
- the kit's page shell and footer, so a short page fits the screen with the footer at its foot, and the footer carries the Kith Framework and JRVS.works stamps;
- `kithtown/astro`'s llms.txt, sitemap, baseline security headers and build refusals;
- a `wrangler.jsonc` for Workers Static Assets on the domain;
- one gate registry (`gates.config.ts`: build, Biome, typecheck, tests) that `bun run check`, the lefthook pre-push and CI all run;
- CI on the shared Test, Audit and Review from [jrvs-works/ci](https://github.com/jrvs-works/ci) at `@v1`, a Deploy that ships once CI is green on main, workflow lint, and Dependabot for the JRVS.works libraries the day they ship (exempt from `bunfig.toml`'s three-day install hold);
- the `kithtown` Claude Code plugin enabled in `.claude/settings.json` (its `base-settings.json`), and an `AGENTS.md` with the family's rules, read by Claude Code through `CLAUDE.md`.

The folder's name is the domain unless `--domain` says otherwise, and the display name is the domain unless `--name` does. It refuses a folder that already holds anything.

`--rules-repo` names the private repo that holds the game's rules text, checked out beside the site: the site gets `bun run rules:find` and `rules:extract` (the `kithtown rules` CLI), a gitignored `rules/` folder, and an `AGENTS.md` section on finding and citing a rule.

MIT. Part of [the Kith Framework](https://dev.kith.town).
