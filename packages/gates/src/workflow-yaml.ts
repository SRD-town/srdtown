import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Manifest } from './repo'
import { workspaces } from './repo'

/** A parsed YAML mapping. */
export type Yaml = Record<string, unknown>

/** A workflow or composite action: its repo-relative path and parsed document. */
export interface WorkflowFile {
  readonly path: string
  readonly doc: Yaml
}

/** A step and where it sits: `jobs.<id>.steps[n]` or `runs.steps[n]`. */
export interface Step {
  readonly where: string
  readonly step: Yaml
}

export const isObject = (value: unknown): value is Yaml =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Every step in a workflow's jobs, or a composite action's `runs.steps`. */
export function stepsOf(file: WorkflowFile): Step[] {
  const out: Step[] = []
  const jobs = isObject(file.doc.jobs) ? file.doc.jobs : {}
  for (const [job, def] of Object.entries(jobs)) {
    if (!isObject(def) || !Array.isArray(def.steps)) continue
    def.steps.forEach((step, i) => {
      if (isObject(step)) out.push({ where: `jobs.${job}.steps[${i}]`, step })
    })
  }
  const runs = isObject(file.doc.runs) ? file.doc.runs : undefined
  if (runs && Array.isArray(runs.steps)) {
    runs.steps.forEach((step, i) => {
      if (isObject(step)) out.push({ where: `runs.steps[${i}]`, step })
    })
  }
  return out
}

/** Shell text with comment lines removed: prose about a command is not the command. */
export const executable = (script: string): string =>
  script
    .split('\n')
    .filter(line => !/^\s*#/.test(line))
    .join('\n')

/** A job's `needs:`, string or list, as a list. */
export function needsOf(job: unknown): string[] {
  if (!isObject(job)) return []
  const needs = job.needs
  if (typeof needs === 'string') return [needs]
  return Array.isArray(needs) ? needs.filter((n): n is string => typeof n === 'string') : []
}

/** What the workflow gates read: the files, the manifests and the bins the lockfile records. */
export interface WorkflowContext {
  /** Workflows and composite actions, repo-relative. */
  readonly files: readonly WorkflowFile[]
  /** `package.json` path (repo-relative) to manifest; the root is `package.json`. */
  readonly manifests: ReadonlyMap<string, Manifest>
  /** Package name to the bins bun.lock records for it. */
  readonly lockBins: ReadonlyMap<string, readonly string[]>
  readonly exists: (path: string) => boolean
}

interface BunYaml {
  readonly YAML: { parse(text: string): unknown }
  readonly JSONC: { parse(text: string): unknown }
}

function bun(): BunYaml {
  const runtime = (globalThis as { Bun?: BunYaml }).Bun
  if (!runtime) throw new Error('workflows: this gate parses YAML and runs under Bun only')
  return runtime
}

/**
 * Reads `.github/workflows/*.yml` and `.github/actions/<name>/action.yml`, the root manifest and
 * every workspace's but those in `exclude`, and the bins in `bun.lock`.
 */
export function loadWorkflowContext(
  root: string,
  exclude: readonly string[] = []
): WorkflowContext {
  const { YAML, JSONC } = bun()
  const files: WorkflowFile[] = []
  const parse = (path: string): void => {
    const doc = YAML.parse(readFileSync(join(root, path), 'utf8'))
    files.push({ path, doc: isObject(doc) ? doc : {} })
  }
  const workflows = join(root, '.github/workflows')
  if (existsSync(workflows)) {
    for (const name of readdirSync(workflows).sort()) {
      if (/\.ya?ml$/.test(name)) parse(`.github/workflows/${name}`)
    }
  }
  const actions = join(root, '.github/actions')
  if (existsSync(actions)) {
    for (const entry of readdirSync(actions, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      for (const name of ['action.yml', 'action.yaml']) {
        if (existsSync(join(actions, entry.name, name)))
          parse(`.github/actions/${entry.name}/${name}`)
      }
    }
  }
  const manifests = new Map<string, Manifest>()
  if (existsSync(join(root, 'package.json'))) {
    manifests.set('package.json', JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')))
  }
  for (const { dir, manifest } of workspaces(root)) {
    if (!exclude.includes(dir)) manifests.set(`${dir}/package.json`, manifest)
  }
  // A top-level `packages` key is the package's own name; nested keys (`parent/child`) are the
  // copies one dependent resolved differently.
  const lockBins = new Map<string, string[]>()
  const lockPath = join(root, 'bun.lock')
  if (existsSync(lockPath)) {
    const lock = JSONC.parse(readFileSync(lockPath, 'utf8')) as {
      packages?: Record<string, [string, string, { bin?: Record<string, string> }?]>
    }
    for (const [key, [spec, , meta]] of Object.entries(lock.packages ?? {})) {
      if (spec.slice(0, spec.lastIndexOf('@')) === key && meta?.bin)
        lockBins.set(key, Object.keys(meta.bin))
    }
  }
  return { files, manifests, lockBins, exists: path => existsSync(join(root, path)) }
}
