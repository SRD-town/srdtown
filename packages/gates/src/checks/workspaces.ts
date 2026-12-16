import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** A workspace's `package.json`, as far as the checks read it. */
export interface Manifest {
  readonly name?: string
  readonly scripts?: Readonly<Record<string, string>>
}

/**
 * Every workspace folder the root `package.json` names (`workspaces`, an array or
 * `{ packages }`), root-relative and sorted. A pattern ending in `/*` names each folder under it
 * that holds a `package.json`; any other pattern names one folder. The root itself is not listed.
 */
export function workspaceDirs(root: string): string[] {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    workspaces?: readonly string[] | { packages?: readonly string[] }
  }
  const patterns = Array.isArray(manifest.workspaces)
    ? manifest.workspaces
    : ((manifest.workspaces as { packages?: readonly string[] } | undefined)?.packages ?? [])
  const found = new Set<string>()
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
    } else if (existsSync(join(root, clean, 'package.json'))) found.add(clean)
  }
  return [...found].sort()
}

/** Each workspace's folder and manifest. */
export function workspaceManifests(root: string): { dir: string; manifest: Manifest }[] {
  return workspaceDirs(root).map(dir => ({
    dir,
    manifest: JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8')) as Manifest
  }))
}
