import type { FileSizeOptions } from './file-size'
import { runFileSize } from './file-size'
import type { BuiltinIo } from './io'
import { printers } from './io'
import type { MigrationsOptions } from './migrations'
import { runMigrations } from './migrations'
import type { TestLayoutOptions } from './test-layout'
import { runTestLayout } from './test-layout'

/** Each built-in check's options, by its name. A site sets the ones it runs. */
export interface BuiltinOptions {
  readonly migrations?: MigrationsOptions
  readonly 'file-size'?: FileSizeOptions
  readonly 'test-layout'?: TestLayoutOptions
}

export type BuiltinName = keyof BuiltinOptions

type Runner<K extends BuiltinName> = (
  root: string,
  options: NonNullable<BuiltinOptions[K]>,
  io: BuiltinIo
) => number

const RUNNERS: { readonly [K in BuiltinName]: Runner<K> } = {
  migrations: runMigrations,
  'file-size': runFileSize,
  'test-layout': runTestLayout
}

/** The built-in checks' names, in the order `--help` lists them. */
export const BUILTINS: readonly BuiltinName[] = Object.keys(RUNNERS) as BuiltinName[]

export const isBuiltin = (name: string): name is BuiltinName => Object.hasOwn(RUNNERS, name)

/** Runs one built-in check with the options a config gives it; returns the exit code. */
export function runBuiltin(
  name: BuiltinName,
  options: BuiltinOptions,
  root: string,
  io: BuiltinIo = {}
): number {
  const own = options[name]
  if (own === undefined) {
    printers(io).error(
      `✗ ${name}: the gates config sets no builtins['${name}']; add its options there`
    )
    return 2
  }
  return (RUNNERS[name] as Runner<typeof name>)(root, own as never, io)
}

const isCount = (value: unknown): boolean =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0

/**
 * Every problem with a config's `builtins`, one line each: an unknown name, or a required option
 * missing or of the wrong kind (a `.mjs` config is not type-checked, and a check missing its
 * limit would pass everything).
 */
export function builtinProblems(builtins: unknown): string[] {
  if (builtins === undefined) return []
  if (typeof builtins !== 'object' || builtins === null) return ['builtins is not an object']
  const problems: string[] = []
  const entries = Object.entries(builtins as Record<string, unknown>)
  for (const [name, options] of entries) {
    if (!isBuiltin(name)) {
      problems.push(`builtins: unknown check "${name}" (known: ${BUILTINS.join(', ')})`)
      continue
    }
    if (typeof options !== 'object' || options === null) {
      problems.push(`builtins['${name}'] is not an object`)
      continue
    }
    const own = options as Record<string, unknown>
    const need = (key: string, ok: (value: unknown) => boolean, kind: string): void => {
      if (!ok(own[key])) problems.push(`builtins['${name}'].${key} must be ${kind}`)
    }
    if (name === 'migrations') {
      need('dir', v => typeof v === 'string' && v !== '', 'a folder')
      if (own.branch !== undefined)
        need('branch', v => typeof v === 'string' && v !== '', 'a branch name')
    }
    if (name === 'file-size') {
      need('max', isCount, 'a whole number')
      need('floor', isCount, 'a whole number')
      const over = own.overBudget
      if (
        over !== undefined &&
        (typeof over !== 'object' || over === null || !Object.values(over).every(isCount))
      ) {
        problems.push(`builtins['file-size'].overBudget must map paths to whole numbers`)
      }
    }
    if (name === 'test-layout') {
      need('floor', isCount, 'a whole number')
      if (own.testScript !== undefined) need('testScript', v => typeof v === 'string', 'a string')
    }
  }
  return problems
}
