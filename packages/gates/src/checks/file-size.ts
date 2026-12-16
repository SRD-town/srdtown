import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { scanFloorProblem } from '../scan'
import type { Git } from './git'
import { gitIn, listedPaths } from './git'
import type { BuiltinIo } from './io'
import { printers } from './io'

/** How the `file-size` check reads a repo. */
export interface FileSizeOptions {
  /** The most lines a source file may have. */
  readonly max: number
  /**
   * Files already over `max`, each held at its size: it may shrink, never grow. Lower an entry
   * when its file shrinks, delete it once the file is within `max`; never raise or add one.
   */
  readonly overBudget?: Readonly<Record<string, number>>
  /** The fewest files the scan must see (a catastrophe floor, about two thirds of today's count). */
  readonly floor: number
  /** File names that count as source. Default `.ts`, `.tsx`, `.js`, `.mjs`. */
  readonly source?: RegExp
  /** Folder names never scanned (tests, test support, generated code). */
  readonly skipDirs?: readonly string[]
  /** File names never scanned. Default tests, `.gen.` and `.generated.` files, and `.d.ts`. */
  readonly skipFiles?: RegExp
}

const SOURCE = /\.(tsx?|m?js)$/
const SKIP_DIRS = ['__tests__', 'e2e', 'test', 'generated', '_generated', 'node_modules']
const SKIP_FILES = /\.(test|e2e|gen|generated)\.[^.]+$|\.d\.ts$/

/** The root-relative paths the check holds to a size. */
export function scannedFiles(
  paths: readonly string[],
  options: Pick<FileSizeOptions, 'source' | 'skipDirs' | 'skipFiles'> = {}
): string[] {
  const source = options.source ?? SOURCE
  const skipFiles = options.skipFiles ?? SKIP_FILES
  const skipDirs = new Set(options.skipDirs ?? SKIP_DIRS)
  return paths.filter(path => {
    if (!source.test(path) || skipFiles.test(path)) return false
    return !path.split('/').some(segment => skipDirs.has(segment))
  })
}

/** Lines in `text` as `wc -l` counts them, plus a final line with no newline. */
export function lineCount(text: string): number {
  if (text === '') return 0
  const newlines = text.split('\n').length - 1
  return text.endsWith('\n') ? newlines : newlines + 1
}

/** Every problem with `sizes` (path to lines) against the budgets, one per line. */
export function sizeProblems(
  sizes: ReadonlyMap<string, number>,
  max: number,
  overBudget: Readonly<Record<string, number>> = {}
): string[] {
  const problems: string[] = []
  for (const [path, lines] of sizes) {
    const budget = overBudget[path] ?? max
    if (lines > budget) {
      problems.push(
        path in overBudget
          ? `${path} is ${lines} lines, over the ${budget} it is held at. Split it; never raise its overBudget entry.`
          : `${path} is ${lines} lines, over the ${max}-line limit. Split it into modules; never add an overBudget entry.`
      )
    }
  }
  for (const [path, budget] of Object.entries(overBudget)) {
    const lines = sizes.get(path)
    if (lines === undefined) {
      problems.push(`overBudget names ${path}, which is not a scanned file. Delete the entry.`)
    } else if (lines <= max) {
      problems.push(
        `${path} is ${lines} lines, within the ${max}-line limit. Delete its overBudget entry (${budget}).`
      )
    } else if (lines < budget) {
      problems.push(
        `${path} is ${lines} lines, under the ${budget} it is held at. Lower its overBudget entry to ${lines}.`
      )
    }
  }
  return problems
}

/**
 * The `file-size` check: no source file grows past `max` lines, and each file already over is
 * held at its size. Tests and generated files are not scanned. Returns the exit code.
 */
export function runFileSize(
  root: string,
  options: FileSizeOptions,
  io: BuiltinIo = {},
  git: Git = gitIn(root)
): number {
  const { log, error } = printers(io)
  const overBudget = options.overBudget ?? {}
  const files = scannedFiles(listedPaths(root, git), options)
  const floor = scanFloorProblem('file-size', files.length, options.floor)
  if (floor) {
    error(floor)
    return 1
  }
  const sizes = new Map(files.map(p => [p, lineCount(readFileSync(join(root, p), 'utf8'))]))
  const problems = sizeProblems(sizes, options.max, overBudget)
  if (problems.length > 0) {
    error(`file-size: ${problems.length} problem(s):`)
    for (const problem of problems) error(`  ${problem}`)
    return 1
  }
  log(
    `file-size: ${files.length} source files within ${options.max} lines; ${Object.keys(overBudget).length} held at their size`
  )
  return 0
}
