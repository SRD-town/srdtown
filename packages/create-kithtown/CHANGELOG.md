# create-kithtown

## 2.23.0

No changes in this release.

## 2.22.0

No changes in this release.

## 2.21.2

No changes in this release.

## 2.21.1

No changes in this release.

## 2.21.0

No changes in this release.

## 2.20.0

No changes in this release.

## 2.19.0

No changes in this release.

## 2.18.0

No changes in this release.

## 2.17.0

No changes in this release.

## 2.16.0

No changes in this release.

## 2.15.0

No changes in this release.

## 2.14.0

No changes in this release.

## 2.13.0

### Minor Changes

- [#245](https://github.com/kith-town/kith-town/pull/245) [`f23a247`](https://github.com/kith-town/kith-town/commit/f23a2476167dc433c30137a182464850447e43f2) Thanks [@alxjrvs](https://github.com/alxjrvs)! - New sites enable the `kithtown` Claude Code plugin (its baseline settings) and get an `AGENTS.md` with the family's rules and a `CLAUDE.md` that imports it.

- [#238](https://github.com/kith-town/kith-town/pull/238) [`a935078`](https://github.com/kith-town/kith-town/commit/a9350782b4caab25d00e01c539f19301dfea3613) Thanks [@alxjrvs](https://github.com/alxjrvs)! - New sites get one gate registry (`bun run check`, pre-push, CI), Biome, the bunfig install hold, CI on jrvs-works/ci@v1, Deploy, workflow lint and Dependabot for the JRVS.works libraries.

- [#248](https://github.com/kith-town/kith-town/pull/248) [`219e55a`](https://github.com/kith-town/kith-town/commit/219e55a0c942fde01e08aae79bcb5a8c2373243d) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `--rules-repo <repo>` wires a new site to its game's private rules repo: `bun run rules:find` and `rules:extract`, a gitignored `rules/`, and an `AGENTS.md` section on citing a rule.

- [#226](https://github.com/kith-town/kith-town/pull/226) [`571279b`](https://github.com/kith-town/kith-town/commit/571279bcc2c45bd98ba445813ce7f2d53e956e07) Thanks [@alxjrvs](https://github.com/alxjrvs)! - New: `create-kithtown`, so `bun create kithtown moves.town` starts a game site on `kithtown`: Reference, Build and Campaigns, the kit's page shell and footer stamps, baseline headers, llms.txt and a Workers Static Assets config.
