# @kithtown/rules

One package for a game's private rules text: extract the PDFs, find a rule with its page, and check a site's data against the books. It holds no rules text: each site points it at its own private rules repo.

- `extractAll`, `extractPdf`: write `extracted/<book>.txt` (poppler's reading order) and `extracted/raw/<book>.txt` (content-stream order) from the PDFs, with a `<!-- page N -->` marker before each page. Needs `pdftotext`.
- `extractRules`, `manifestTargets`, `unlistedTarget`, `extractTargets`: extract as a rules repo's `manifest.json` lists its PDFs (each entry's `text` and `raw` paths; a PDF on disk it doesn't list yet goes beside its listed neighbours). It writes only those files and deletes nothing, so a transcribed errata beside them stays; a listed PDF that isn't pulled is skipped. `kithtown-rules extract --manifest` uses it; without the flag, `extractAll`.
- `buildManifest`, `manifestProblems`, `writeManifest`, `readManifestConfig`: a private rules repo's `manifest.json` and per-book contents pages (`extracted/toc/<book>.md`, the PDF's outline with pages), from the repo's `manifest.config.json`: its areas (a folder each, with a kind, whether it is current, its text and raw layer folders, whether to write contents pages, which layers it requires), hand transcripts, an edition pattern and a sources file whose fields (a `url`, a `kind`) join the entry of the same path. A binary kept outside git keeps its committed entry, so the check runs without the PDFs; one gone for good is listed under `removed`, and one moved drops its old entry once it is on disk at its new path. List a layer the extractor must write under the area's `requires`: the manifest then names its path before it exists, and `extract --manifest` writes it. `kithtown-rules manifest [repo] [--check]` runs them; `--check` names a stale manifest or contents page, a missing layer, page markers that don't match the PDF's pages, and a text with no PDF behind it. Needs `pdfinfo` and `pdftohtml` for a PDF on disk.
- `findExtractDir`: finds the extract (`$RULES_EXTRACT_DIR`, `rules/extracted`, the main checkout's, or a sibling rules repo's).
- `splitPages`, `readPages`: page number to text.
- `fold`, `joinWraps`: typography folded and line wraps joined, so a term matches across a line break.
- `findHits`, `formatHit`, `termPattern`, `snippets`: term search that cites `Book p.N`.
- `pickLatest`: which extract file is which book, latest edition first.

## The fidelity check (`@kithtown/rules/fidelity`)

A site that copies rules text word for word holds every string to the books, and records a verdict for each in a lock that holds no book text, so CI can check it without the books.

- `collectProse`: every string in the dataset, keyed `file#entity.path`, with the citations of the nearest record that has them.
- `loadLibrary`: both layers of each book's latest extract, matched to the citations it answers for.
- `verifyProse`: a verdict per string. An exact match near the cited page is `verbatim` (`elsewhere`, `other-book` when it is not where cited); a near-miss is aligned and filed as layout noise (`verbatim artefact`), one of the site's named deviations, or drift (`typo`, `spelling`, `omission`, `added-text`, `paraphrase`, `split-merged`, `no-match`). Sites add `rewrites`, `ruling`, `deviation` and `normalizeSpelling`.
- `lockFromResults`, `serializeLock`: the lock. Each entry is `"<hash> <stamp> <verdict>[ <reason>]"`; the stamp hashes the book passage, so only the books can produce it.
- `lockMismatches`: the books-side check. Re-verify, then compare: an entry whose verdict, reason or stamp differs was not written from these books.
- `runLockGate`: the CI gate. It fails on a string with no verdict for its current text, a stale or malformed entry, or a drift count off its baseline.

```ts
import { collectProse, loadLibrary, verifyProse } from '@kithtown/rules/fidelity'
```

## CLI

Once the package is a dependency of the site:

```bash
bunx kithtown-rules find ember die --dir=../example-rules/extracted
bunx kithtown-rules extract rules
bunx kithtown-rules manifest --check   # in a rules repo
```

```ts
import { findHits, formatHit } from '@kithtown/rules'
```

MIT. Part of [Kith.town](https://dev.kith.town).
