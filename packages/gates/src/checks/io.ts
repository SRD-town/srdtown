/** Where a built-in check prints, and whether it runs in CI. */
export interface BuiltinIo {
  readonly log?: (line: string) => void
  readonly error?: (line: string) => void
  /** Default: whether `CI` is set. */
  readonly ci?: boolean
}

/** The lines a built-in prints to stdout and stderr, from its `io` or the process. */
export function printers(io: BuiltinIo): {
  log: (line: string) => void
  error: (line: string) => void
} {
  return {
    log: io.log ?? ((line: string) => process.stdout.write(`${line}\n`)),
    error: io.error ?? ((line: string) => process.stderr.write(`${line}\n`))
  }
}
