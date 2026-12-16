import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** A workspace's `package.json`, as far as the checks read it. */
export interface Manifest {
  readonly name?: string
  readonly scripts?: Readonly<Record<string, string>>
}

/** What the root `package.json` names as workspaces, and the patterns this reader can't follow. */
export interface Workspaces {
  /** Root-relative folders, sorted. */
  readonly dirs: string[]
  /** One line per pattern that is neither `dir/*` nor a folder with a `package.json`. */
  readonly problems: string[]
}

/**
 * Every workspace folder the root `package.json` names (`workspaces`, an array or
 * `{ packages }`). A pattern ending in `/*` names each folder under it that holds a
 * `package.json`; any other pattern must be one such folder, or it is a problem (a wider glob or
 * a negation is not read, and silently skipping it would skip its workspaces). The root itself
 * is not listed.
 */
export function readWorkspaces(root: string): Workspaces {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    workspaces?: readonly string[] | { packages?: readonly string[] }
  }
  const patterns = Array.isArray(manifest.workspaces)
    ? manifest.workspaces
    : ((manifest.workspaces as { packages?: readonly string[] } | undefined)?.packages ?? [])
  const found = new Set<string>()
  const problems: string[] = []
  for (const pattern of patterns) {
    const clean = pattern.replace(/^\.\//, '').replace(/\/$/, '')
    if (clean.endsWith('/*')) {
      const base = clean.slice(0, -2)
      if (!existsSync(join(root, base))) continue
      for (const entry of readdirSync(join(root, base), { withFileTypes: true })) {
        if (entry.isDirectory() && existsSync(join(root, base, entry.name, 'package.json'))) {
          found.add(`${base}/${entry.name}`)
        }
      }
    } else if (!/[*?[\]{}!]/.test(clean) && existsSync(join(root, clean, 'package.json'))) {
      found.add(clean)
    } else {
      problems.push(
        `workspace pattern "${pattern}" is neither dir/* nor a folder with a package.json`
      )
    }
  }
  return { dirs: [...found].sort(), problems }
}

/** Each workspace's folder and manifest; a manifest that can't be read is a problem. */
export function workspaceManifests(root: string): {
  manifests: { dir: string; manifest: Manifest }[]
  problems: string[]
} {
  let workspaces: Workspaces
  try {
    workspaces = readWorkspaces(root)
  } catch (error) {
    return { manifests: [], problems: [`could not read package.json: ${String(error)}`] }
  }
  const manifests: { dir: string; manifest: Manifest }[] = []
  const problems = [...workspaces.problems]
  for (const dir of workspaces.dirs) {
    try {
      const text = readFileSync(join(root, dir, 'package.json'), 'utf8')
      manifests.push({ dir, manifest: JSON.parse(text) as Manifest })
    } catch (error) {
      problems.push(`could not read ${dir}/package.json: ${String(error)}`)
    }
  }
  return { manifests, problems }
}
