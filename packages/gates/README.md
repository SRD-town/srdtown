# @kithtown/gates

One list of every check an SRD site runs. `bun run check`, pre-push and CI all read the same registry with a different profile, so no path skips a gate. Checks run in parallel and end in a pass/fail table; a failure prints the registry's fix above the check's own output.

```ts
// gates.config.ts under Bun; gates.config.mjs where Node runs it (Node before 22.18 can't read .ts)
import { defineGates } from '@kithtown/gates'

export default defineGates({
  profiles: ['full', 'fast', 'ci'],
  areas: ['code', 'docs'],
  checks: [
    {
      id: 'typecheck',
      guards: 'TypeScript across every workspace',
      fix: 'fix the type error',
      cmd: ['bun', 'run', 'typecheck'],
      areas: ['code'],
      profiles: ['full', 'fast', 'ci']
    }
  ]
})
```

```bash
kithtown-gates                       # the first profile
kithtown-gates --fast                # or --profile=<name>
kithtown-gates typecheck biome       # just these, whatever the profile
kithtown-gates --areas=docs --skip=audit --jobs=4
kithtown-gates --list
kithtown-gates hygiene               # the kit's own gates, below
```

## Library

- `defineGates`, `parseArgs`, `selectChecks`, `runChecks`, `runGates`, `formatFailure`, `formatTable`: the runner. A check marked `first` runs alone before the rest (it writes files others read); if it fails, the rest are skipped, unless it says `blocks: false`. A config's `prepare` (`{ cmd, does }`) runs once before any check, whatever is selected (bringing generated files current, say); its failure stops the run. In GitHub Actions every check's output prints in a collapsed group, and a failure also as an annotation.
- `walk`: every file under a folder, never entering `node_modules` (or the folders you name). `listFiles`: files by extension, never entering `node_modules`, `dist`, `generated/` or dot-directories.
- `assertScanFloor`, `scanFloorProblem`: a scanning gate proves it scanned the tree it was written for, so a renamed folder can't leave it green having checked nothing.
- `RuleSet`, `evaluate`, `formatFailures`, `runRuleSets`, `isExempt`, `exemptionProblems`: rule sets where every rule must find nothing, and every exemption carries a written reason.

## Built-in gates

A check runs a command (`cmd`) or a function in-process (`run`). The kit's built-in gates are `run` checks: each factory returns a whole registry entry, so a site configures one in `gates.config.ts` and keeps no script of its own. Each takes `profiles` and, optionally, `areas`, `id`, `guards` and `fix`.

```ts
import { defineGates, fileSize, migrations, testLayout } from '@kithtown/gates'

const ALL = ['full', 'fast', 'ci']
export default defineGates({
  profiles: ALL,
  checks: [
    fileSize({ max: 600, overBudget: { 'src/big.ts': 655 }, floor: 400, profiles: ALL }),
    testLayout({ floor: 300, script: 'bun test', profiles: ALL }),
    migrations({ dir: 'apps/web/migrations', profiles: ALL })
  ]
})
```

| Gate | Holds |
|-|-|
| `fileSize` | No source file over `max` lines (600); a file already over is held at its size in `overBudget`, and an entry with slack fails. Tests and generated files are not held. |
| `testLayout` | Every `*.test.ts(x)` sits in `__tests__/`, no other file `bun test` would run, and (with `script`) every workspace's `test` script is that one. |
| `observability` | Browser errors reach Workers Issues: the module posts to `ERROR_REPORT_PATH`, every entry (a module, or an `.astro` file's scripts) calls the init, the Worker routes the report; with `headers`, the CSP lets it and Web Analytics through; with `wranglers`, Logs, Issues and source maps are on. Reads TypeScript parsed, so it runs under Bun. |
| `workflows` | From one YAML parse of `.github/`: `aggregator`, the aggregate job `needs:` every CI job and the declared ruleset requires it (and has every other gate's workflow); `pinning` (on by default), every `bunx`/`npx` tool the lockfile doesn't resolve carries an exact version; `secretsEnv`, a job reads an Environment secret only inside that Environment, no job reads a retired one, and the sentinel maps them all from outside. `extra` adds a site's own invariants on the same parse. Runs under Bun. |
| `docDrift` | What the docs tell a reader is still true. Over the live docs (root and workspace `AGENTS.md`/`CLAUDE.md`, `README.md`, `.claude/rules/`, plus `docs`) and `.claude/hooks/`: `paths`, every backticked repo path exists unless the words beside it mark it history or a plan; `scripts`, every `bun run`, `bun --filter` and (with `registry`) `bun run check <id>` is real; `fixes` (with `registry`), the gates' own fix hints name real paths and commands; `links`, every relative link in a tracked `.md` lands on a file and heading; `size`, `CLAUDE.md` and rules within their character budgets. `extra` adds a site's own doc rules. The markdown helpers (`splitMarkdownBlocks`, `headingSlugs`, `gitignoredMatcher`, …) are exported for them. |
| `migrations` | Against `origin/main`: no D1 migration edited or deleted, a new one numbered after them and named `NNNN_snake_case.sql`, a drop or rename only with a `-- contract:` line. Skips locally (fails in CI) when main can't be read. |

A scanning gate takes a `floor` (see `assertScanFloor`). Files are read with `git ls-files`, tracked and new.

## Hygiene gates

- `noRulesText`: no file under `rules/` (where a site checks out the private rules text) is tracked by git.
- `botOnly`: sites reach Discord through `@kithtown/bot`, never `@randsum/discord` (no import, no dependency).

## Playwright (`@kithtown/gates/playwright`)

The kit's half of a site's browser specs. The preset, axe scan, `shot` and `gallery` are generic and live in `jrvs-works-ci/playwright`; this adds what only kit sites agree on.

```ts
import { scanPages } from 'jrvs-works-ci/playwright/axe'
import { kitSettled, needlessScroll } from '@kithtown/gates/playwright'

const { violations } = await scanPages({ browser, baseURL, pages: ['/'], settled: kitSettled })
await page.goto('/about/')
expect(await needlessScroll(page)).toEqual([])
```

- `kitSettled(page, { timeout })`: an Astro page is settled once its `load`/`idle`/`only` islands and on-screen `visible` ones have mounted (`interaction` islands never wait), no `[role=status][aria-label=Loading]` skeleton shows and nothing is `aria-busy`.
- `needlessScroll(page)`: the No needless scrolling rule as findings, `[]` when it holds. A page that scrolls while `main` is taller than its content, a short page whose footer is not at the foot of the screen, and a fixed or sticky footer each fail.

## Workers Builds (`@kithtown/gates/workers-builds`)

Cloudflare Workers Builds runs one command per dashboard line; point each at a script in the site's repo, so what a build does is reviewed in git. The subpath holds what every site's script repeats:

```ts
// tools/workers-builds.ts (ROOT, WEB and BOT: the repo's, site's and bot's directories)
import { branchOf, commitOf, nodeShell, onlyOn, refuseOtherBuild, workersBuilds } from '@kithtown/gates/workers-builds'

const run = workersBuilds(
  {
    build: (env, sh) => sh.run(['bun', '--filter', 'web', 'build'], { env: { PUBLIC_COMMIT_REF: commitOf(env, sh).slice(0, 12) } }),
    deploy: (env, sh) => {
      onlyOn(branchOf(env, sh), 'main', true, 'deploy')
      sh.run(['bunx', 'wrangler', 'deploy'], { cwd: WEB })
    },
    'deploy-bot': (env, sh) => {
      onlyOn(branchOf(env, sh), 'main', true, 'deploy-bot')
      refuseOtherBuild(env, 'my-bot', 'deploy-bot') // never deploy the bot from the site's build
      sh.run(['bunx', 'wrangler', 'deploy'], { cwd: BOT })
    }
  },
  { script: 'bun tools/workers-builds.ts' }
)
if (import.meta.main) process.exit(run(process.argv.slice(2), process.env, nodeShell(ROOT)))
```

| Export | What it does |
|-|-|
| `nodeShell(root)` | Runs and reads commands (the `Shell` a site's tests replace) |
| `branchOf`, `commitOf` | The branch and commit, from Workers Builds or git |
| `onlyOn(branch, production, want, what)` | Refuses a deploy off production, or a Preview on it |
| `refuseOtherBuild(env, worker, what)` | Refuses to deploy one Worker from another's build |
| `previewName`, `previewOrigin` | A branch's Preview name and where it answers, known before it exists |
| `deployPreview(sh, opts)` | `wrangler preview`, remade when it lacks a base secret, checked against its origin |
| `secretNames`, `previewUrlOf` | Read wrangler's JSON output |
| `workersBuilds(commands, { script })` | The command table as a CLI: exit 0, 1 on `FATAL:`, 2 for usage |

Runs under Node 20+ and Bun. MIT. Part of [the Kith Framework](https://dev.kith.town).
