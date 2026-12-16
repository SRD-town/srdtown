import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

/** Runs git in a directory: `ok` is a zero exit, `out` its stdout (trimmed, unless `-z` asks for NUL-separated output). */
export type Git = (args: readonly string[]) => { ok: boolean; out: string }

/** A `Git` that runs the real git in `cwd`. */
export function gitIn(cwd: string): Git {
  return args => {
    try {
      const out = execFileSync('git', args, {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        maxBuffer: 64 * 1024 * 1024
      })
      return { ok: true, out: args.includes('-z') ? out : out.trim() }
    } catch (error) {
      const stdout = (error as { stdout?: unknown }).stdout
      return { ok: false, out: typeof stdout === 'string' ? stdout.trim() : '' }
    }
  }
}

/**
 * Root-relative paths that exist: tracked, and untracked but not ignored, so a new file fails a
 * gate before it is committed.
 */
export function listedPaths(root: string, git: Git = gitIn(root)): string[] {
  const listed = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
  if (!listed.ok) throw new Error(`could not list the files git sees under ${root}`)
  return listed.out.split('\0').filter(path => path !== '' && existsSync(join(root, path)))
}
