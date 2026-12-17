# @srdtown/rules

## 2.26.2

No changes in this release.

## 2.26.1

No changes in this release.

## 2.26.0

No changes in this release.

## 2.25.0

No changes in this release.

## 2.24.0

No changes in this release.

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

### Minor Changes

- [#272](https://github.com/kith-town/kith-town/pull/272) [`d9bd82c`](https://github.com/kith-town/kith-town/commit/d9bd82c85571758e3f89fdb16164a86759265c9f) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `@kithtown/rules/pdf` (`kithtown/rules/pdf`) reads a PDF SRD for its layout: `readPdf` gives each page's lines with their boxes and their runs of one font, size, weight and slant, ligatures spelled out and broken words joined; `joinLines` and `runsMarkdown` turn a paragraph's runs into Markdown with bold and italic. Its PDF engine, `mupdf`, is an optional peer, loaded only by that subpath.
  
  A web SRD's table nested in a cell now keeps its padded spans: `unspanTables` works innermost first, so rebuilding an outer row no longer drops the inner table's fix.

## 2.16.0

### Minor Changes

- [#259](https://github.com/kith-town/kith-town/pull/259) [`2da6fd8`](https://github.com/kith-town/kith-town/commit/2da6fd8662cdfb1245fd3486678087b02034d288) Thanks [@alxjrvs](https://github.com/alxjrvs)! - A web SRD is a rules source. `GameConfig.rules` takes `{ web }` (an SRD of open web pages, checked as a URL) beside a private rules repo, with `isWebRules` to tell them apart. The new `@kithtown/rules/web` (`kithtown/rules/web`) imports one: `importWebSrd` fetches each page once into a cache and turns its text into Markdown (art left out, links between pages pointed at the site's own routes), and `writeWebExtract` writes the page-marked extract `kithtown-rules find` searches. Its HTML and Markdown libraries are optional peers, loaded only by that subpath.

## 2.15.0

No changes in this release.

## 2.14.0

No changes in this release.

## 2.13.0

No changes in this release.

## 2.12.0

No changes in this release.

## 2.11.0

No changes in this release.

## 2.10.0

No changes in this release.

## 2.9.1

No changes in this release.

## 2.9.0

No changes in this release.

## 2.8.0

No changes in this release.

## 2.7.0

No changes in this release.

## 2.6.0

No changes in this release.

## 2.5.0

### Minor Changes

- [#194](https://github.com/kith-town/kith-town/pull/194) [`78629fc`](https://github.com/kith-town/kith-town/commit/78629fca010ef13622a9b3adf42f55ffcbb0df25) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `kithtown-rules manifest [repo] [--check]` writes a private rules repo's `manifest.json` and per-book contents pages from its `manifest.config.json`, and checks them in CI: one tool for every rules repo instead of a copy in each.

## 2.4.0

No changes in this release.

## 2.3.0

No changes in this release.

## 2.2.0

No changes in this release.

## 2.1.0

No changes in this release.

## 2.0.0

### Major Changes

- [#160](https://github.com/kith-town/kith-town/pull/160) [`a0d4ca3`](https://github.com/kith-town/kith-town/commit/a0d4ca36e4ec03d77d85a72307671386071927bb) Thanks [@alxjrvs](https://github.com/alxjrvs)! - SRD.town is now Kith.town. Every package moves to a new name: `srdtown` is now `kithtown`, `@srdtown/*` is `@kithtown/*`, and `@srdtown/kith` (Kith's /v1 client) is `@kithtown/client`. The CLIs `srdtown-gates` and `srdtown-rules` are `kithtown-gates` and `kithtown-rules` (`kithtown gates|rules`). `<st-srdtown-stamp>` is `<st-kithtown-stamp>`, now Kith's round table and "Kith.town", linking to dev.kith.town, and the footer's `srdtown-stamp` part is `kithtown-stamp`. `/api/info.json` sends `kithtown: { compat }`; `parseApiInfo` still reads a 1.x site's `srdTown`. The old packages are deprecated with a pointer here. To move a site: swap the dependency and imports (`srdtown/ui/button` becomes `kithtown/ui/button`), the bin names, and any `st-srdtown-stamp` tag.

## 1.4.0

No changes in this release.

## 1.3.0

### Patch Changes

- [#132](https://github.com/SRD-town/srdtown/pull/132) [`47ccab2`](https://github.com/SRD-town/srdtown/commit/47ccab2543429e9ccf67118c15f8593c0202eaed) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Point the repository links at the new GitHub home, SRD-town/srdtown.

## 1.2.0

No changes in this release.

## 1.1.0

### Patch Changes

- [#125](https://github.com/jrvs-works/srdtown/pull/125) [`69c7013`](https://github.com/jrvs-works/srdtown/commit/69c701371d568a1350548a0dc5f4598f18acade2) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The kit's name in the READMEs is now SRD.town. Package names stay `@srdtown/*`.

## 1.0.0

### Major Changes

- [#111](https://github.com/jrvs-works/srdtown/pull/111) [`0a96b77`](https://github.com/jrvs-works/srdtown/commit/0a96b77fdfa185fc998b4e854b66130f9eb2190b) Thanks [@alxjrvs](https://github.com/alxjrvs)! - SrdTown 1.0. The Stage 1 exit check passed: SalvageUnion.io and Duality Town run on the kit with builds identical to before it. From 1.0 on, the packages follow semver, so a breaking change needs a major version and sites can take minor and patch updates automatically. No code changes in this release.

## 0.31.2

No changes in this release.

## 0.31.1

No changes in this release.

## 0.31.0

No changes in this release.

## 0.30.0

No changes in this release.

## 0.29.1

No changes in this release.

## 0.29.0

No changes in this release.

## 0.28.0

No changes in this release.

## 0.27.0

No changes in this release.

## 0.26.0

No changes in this release.

## 0.25.0

No changes in this release.

## 0.24.0

No changes in this release.

## 0.23.0

No changes in this release.

## 0.22.0

No changes in this release.

## 0.21.0

No changes in this release.

## 0.20.0

No changes in this release.

## 0.19.0

No changes in this release.

## 0.18.0

No changes in this release.

## 0.17.0

No changes in this release.

## 0.16.0

### Minor Changes

- [#63](https://github.com/jrvs-works/srdtown/pull/63) [`60c7232`](https://github.com/jrvs-works/srdtown/commit/60c7232fd506258b797cef1a21cc50842da1f4c4) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `srdtown-rules extract --manifest` follows a rules repo's `manifest.json` (`extractRules`, `manifestTargets`, `unlistedTarget`, `extractTargets`). Each listed PDF's text goes where the entry's `text` and `raw` say (`null` or absent means none; when no PDF entry names a `raw` path, every raw layer goes beside its text in that `extracted/` folder's `raw/`). A PDF on disk the manifest doesn't list yet goes beside the listed books in its folder (a PDF with none, such as a map or a tooling fixture, is skipped), and a listed PDF that isn't pulled is skipped, both logged. It writes only those files and deletes nothing, so a transcribed errata or a web page's text stays; a `.txt` the manifest doesn't account for is named, since it is searched too. Two layers can't share a path (case-folded) or overwrite a listed file, and every PDF extracts before any text is written. A listed PDF moved elsewhere (a superseded edition) is named so its old text can be deleted. Without `--manifest`, extract works as before, but refuses a repo that has a `manifest.json` (its deletions would remove the manifest's transcripts): a site whose `rules:extract` runs on such a repo adds `--manifest`. An unknown flag is a usage error.

## 0.15.1

No changes in this release.

## 0.15.0

No changes in this release.

## 0.14.0

No changes in this release.

## 0.13.0

No changes in this release.

## 0.12.0

No changes in this release.

## 0.11.0

No changes in this release.

## 0.10.0

No changes in this release.

## 0.9.0

No changes in this release.

## 0.8.0

No changes in this release.

## 0.7.1

No changes in this release.

## 0.7.0

No changes in this release.

## 0.6.1

No changes in this release.

## 0.6.0

No changes in this release.

## 0.5.0

No changes in this release.

## 0.4.1

No changes in this release.

## 0.4.0

### Patch Changes

- [#22](https://github.com/jrvs-works/srdtown/pull/22) [`964b92a`](https://github.com/jrvs-works/srdtown/commit/964b92a00a952ad73f6099a9ef420927740c6c47) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `srdtown-gates` and `srdtown-rules` stop quietly when their output is piped into a reader that closes early (`| head`), instead of crashing with EPIPE; the exit code is still the run's own.

## 0.3.0

No changes in this release.

## 0.2.0

### Minor Changes

- [#9](https://github.com/jrvs-works/srdtown/pull/9) [`505c57a`](https://github.com/jrvs-works/srdtown/commit/505c57a408fba8f9b7a9c4641240aac33f0ac619) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Add `@srdtown/rules/fidelity`: the rules-fidelity check from SalvageUnion.io, made game-neutral. `collectProse` gathers a dataset's strings with their citations; `verifyProse` compares each with the books (tiered exact search near the cited page, then a token alignment whose differences are filed as layout artefacts, the site's named deviations, or drift); `lockFromResults` and `runLockGate` keep the lock of verdicts that CI checks without the books. Data hashes match SalvageUnion.io's lock; a site re-runs the comparison once on adoption, since the near-miss rules are stricter about numbers and page breaks.

- [#4](https://github.com/jrvs-works/srdtown/pull/4) [`2847dce`](https://github.com/jrvs-works/srdtown/commit/2847dce129a071077591f69b67dd2e0aae6f5f6c) Thanks [@alxjrvs](https://github.com/alxjrvs)! - First release of `@srdtown/rules`: the rules extractor (`pdftotext`, flow and raw layers with page markers), the extract finder, page splitting, typographic folding, and term search that cites `Book p.N`, with the `srdtown-rules` CLI.
