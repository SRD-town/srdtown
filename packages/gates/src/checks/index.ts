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
