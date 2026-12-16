import { scanFloorProblem } from '../scan'
import type { Git } from './git'
import { gitIn, listedPaths } from './git'
import type { BuiltinIo } from './io'
import { printers } from './io'
import { workspaceManifests } from './workspaces'

/** How the `test-layout` check reads a repo. */
export interface TestLayoutOptions {
  /** The fewest test files the scan must see (about two thirds of today's count). */
  readonly floor: number
  /** The folder every test sits in. Default `__tests__`. */
  readonly dir?: string
  /** The one `test` script every workspace that has one runs. Absent: not checked. */
  readonly testScript?: string
}

const TEST_FILE = /\.test\.tsx?$/
/** What `bun test` runs by default: `.test`, `_test`, `.spec` and `_spec` files. */
const BUN_TEST_FILE = /(?:\.test|_test|\.spec|_spec)\.(?:js|jsx|ts|tsx|mjs|cjs|mts|cts)$/
const SKIPPED = (path: string): boolean =>
  path.split('/').some(part => part === 'node_modules' || part.startsWith('.'))

/** Test files whose path has no `dir` folder. */
export function siblingTests(paths: readonly string[], dir = '__tests__'): string[] {
  return paths.filter(p => TEST_FILE.test(p) && !p.split('/').includes(dir))
}

/** Files `bun test` runs that are not named `*.test.ts(x)`. */
export function strayTests(paths: readonly string[]): string[] {
  return paths.filter(p => BUN_TEST_FILE.test(p) && !TEST_FILE.test(p) && !SKIPPED(p))
}

/** Workspaces whose `test` script is set and is not `script`, one problem each. */
export function scriptDrift(
  scripts: readonly { dir: string; script: string | undefined }[],
  script: string
): string[] {
  return scripts
    .filter(entry => entry.script !== undefined && entry.script !== script)
    .map(entry => `${entry.dir}/package.json's test script is "${entry.script}"`)
}

/**
 * The `test-layout` check: every `*.test.ts(x)` sits in a `__tests__/` folder, nothing else is a
 * file `bun test` would run, and (with `testScript`) every workspace tests the same way. Returns
 * the exit code.
 */
export function runTestLayout(
  root: string,
  options: TestLayoutOptions,
  io: BuiltinIo = {},
  git: Git = gitIn(root)
): number {
  const { log, error } = printers(io)
  const dir = options.dir ?? '__tests__'
  const paths = listedPaths(root, git)
  const tests = paths.filter(p => TEST_FILE.test(p) && !SKIPPED(p))
  const floor = scanFloorProblem('test-layout', tests.length, options.floor)
  if (floor) {
    error(floor)
    return 1
  }
  const workspaces =
    options.testScript === undefined ? { manifests: [], problems: [] } : workspaceManifests(root)
  const scripts = workspaces.manifests.map(({ dir: at, manifest }) => ({
    dir: at,
    script: manifest.scripts?.test
  }))
  const problems = [
    ...siblingTests(tests, dir).map(p => `${p} is outside a ${dir}/ directory`),
    ...strayTests(paths).map(p => `${p} is a file bun test runs; name it *.test.ts(x)`),
    ...workspaces.problems,
    ...(options.testScript === undefined ? [] : scriptDrift(scripts, options.testScript))
  ]
  if (problems.length > 0) {
    error(`test-layout: ${problems.length} problem(s):`)
    for (const problem of problems) error(`  ${problem}`)
    return 1
  }
  log(
    `test-layout: ${tests.length} test files sit in ${dir}/` +
      (options.testScript === undefined
        ? ''
        : `; ${scripts.length} workspaces test with \`${options.testScript}\``)
  )
  return 0
}
