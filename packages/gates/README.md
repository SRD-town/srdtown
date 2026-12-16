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
kithtown-gates check file-size       # one built-in check, below
```

## Library

- `defineGates`, `parseArgs`, `selectChecks`, `runChecks`, `runGates`, `formatFailure`, `formatTable`: the runner. A check marked `first` runs alone before the rest (it writes files others read); if it fails, the rest are skipped, unless it says `blocks: false`. A config's `prepare` (`{ cmd, does }`) runs once before any check, whatever is selected (bringing generated files current, say); its failure stops the run. In GitHub Actions every check's output prints in a collapsed group, and a failure also as an annotation.
- `walk`: every file under a folder, never entering `node_modules` (or the folders you name). `listFiles`: files by extension, never entering `node_modules`, `dist`, `generated/` or dot-directories.
- `assertScanFloor`, `scanFloorProblem`: a scanning gate proves it scanned the tree it was written for, so a renamed folder can't leave it green having checked nothing.
- `RuleSet`, `evaluate`, `formatFailures`, `runRuleSets`, `isExempt`, `exemptionProblems`: rule sets where every rule must find nothing, and every exemption carries a written reason.

## Built-in checks

Checks every site would otherwise write for itself. A site sets their options under `builtins` in its gates config and names each as a check that runs `kithtown-gates check <name>`, so the options sit beside the check in the one registry:

```ts
export default defineGates({
  profiles: ['full', 'fast'],
  builtins: {
    migrations: { dir: 'apps/web/migrations' },
    'file-size': { max: 600, floor: 600, overBudget: { 'src/big.ts': 713 } },
    'test-layout': { floor: 350, testScript: 'bun test' }
  },
  checks: [
    {
      id: 'file-size',
      guards: 'no source file over 600 lines; the files already over are held at their size',
      fix: 'split the file; lower its overBudget entry when it shrinks, never raise or add one',
      cmd: ['bunx', 'kithtown-gates', 'check', 'file-size'],
      profiles: ['full', 'fast']
    }
  ]
})
```

| Check | Holds |
|-|-|
| `migrations` | D1 migrations only append: one on `origin/<branch>` (default `main`) is never edited or deleted; a new one is `NNNN_snake_case.sql`, numbered after them, and drops or renames only with a `-- contract:` line. Without the base ref it fails in CI and skips locally (only a shallow clone is fetched into); a folder the branch lacks yet holds only the new names; an empty folder fails. |
| `file-size` | No source file (tests and generated code aside) is over `max` lines; each file in `overBudget` is held at its size, and the entry must shrink with it. |
| `test-layout` | Every `*.test.ts(x)` sits in a `__tests__/` folder, no other file is one `bun test` would run, and with `testScript` every workspace's `test` script is that one. |

Their options are checked with the rest of the config (`builtinProblems`), so a missing limit is a config error, never a pass. The scanning checks list what git sees (tracked, and untracked but not ignored) and fail under their scan `floor`. Each is also a function (`runMigrations`, `runFileSize`, `runTestLayout`) with its parts exported for tests.

## Hygiene gates

- `noRulesText`: no file under `rules/` (where a site checks out the private rules text) is tracked by git.
- `botOnly`: sites reach Discord through `@kithtown/bot`, never `@randsum/discord` (no import, no dependency).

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

Runs under Node 20+ and Bun. MIT. Part of [Kith.town](https://dev.kith.town).
