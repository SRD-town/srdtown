import { afterEach, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fill, outputPath, parseArgs, scaffold, workerName } from '../src/index'

const TEMPLATE = join(import.meta.dir, '..', 'template')
const VERSION = (
  JSON.parse(readFileSync(join(import.meta.dir, '..', 'package.json'), 'utf8')) as {
    version: string
  }
).version

const temps: string[] = []
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'create-kithtown-'))
  temps.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function site(): { dir: string; files: string[]; read: (path: string) => string } {
  const dir = join(tempDir(), 'moves.town')
  const files = scaffold(TEMPLATE, {
    dir,
    name: 'Moves Town',
    domain: 'moves.town',
    kithtownVersion: VERSION
  })
  return { dir, files, read: path => readFileSync(join(dir, path), 'utf8') }
}

describe('outputPath', () => {
  test('a leading underscore becomes a dot, on any segment', () => {
    expect(outputPath('_gitignore')).toBe('.gitignore')
    expect(outputPath(join('_github', 'workflows', 'ci.yml'))).toBe(
      join('.github', 'workflows', 'ci.yml')
    )
  })
  test('only the listed root names are dotted', () => {
    expect(outputPath(join('public', '_headers'))).toBe(join('public', '_headers'))
    expect(outputPath(join('src', '_github'))).toBe(join('src', '_github'))
    expect(outputPath('_headers')).toBe('_headers')
  })
  test('a trailing .tmpl is dropped', () => {
    expect(outputPath('package.json.tmpl')).toBe('package.json')
  })
})

describe('fill', () => {
  test('fills known keys and refuses unknown ones', () => {
    expect(fill('{{a}}-{{a}}', { a: 'x' })).toBe('x-x')
    expect(() => fill('{{b}}', { a: 'x' }, 'f.txt')).toThrow('f.txt: unknown placeholder {{b}}')
  })
})

describe('workerName', () => {
  test('dots become dashes', () => expect(workerName('www.moves.town')).toBe('www-moves-town'))
})

describe('parseArgs', () => {
  test('the folder is the domain and the name by default', () => {
    expect(parseArgs(['moves.town'], '1.0.0')).toEqual({
      options: {
        dir: 'moves.town',
        name: 'moves.town',
        domain: 'moves.town',
        kithtownVersion: '1.0.0'
      }
    })
  })
  test('--domain and --name, spaced or with =', () => {
    const parsed = parseArgs(['site', '--domain=moves.town', '--name', 'Moves Town'], '1.0.0')
    expect(parsed).toEqual({
      options: { dir: 'site', name: 'Moves Town', domain: 'moves.town', kithtownVersion: '1.0.0' }
    })
  })
  test('a folder that is no domain needs --domain', () => {
    expect(parseArgs(['site'], '1')).toEqual({ error: expect.stringContaining('--domain') })
  })
  test('refuses a bad domain, a risky name, a missing folder and unknown flags', () => {
    expect('error' in parseArgs(['site', '--domain', 'https://moves.town'], '1')).toBe(true)
    for (const name of ["Moves' Town", 'Moves & Town', 'A */ B', 'A/B']) {
      expect('error' in parseArgs(['moves.town', '--name', name], '1')).toBe(true)
    }
    expect('error' in parseArgs([], '1')).toBe(true)
    expect('error' in parseArgs(['moves.town', '--colour', 'red'], '1')).toBe(true)
    expect('error' in parseArgs(['moves.town', '--name'], '1')).toBe(true)
  })
})

describe('scaffold', () => {
  test('writes every file with no placeholder left', () => {
    const { files, read } = site()
    expect(files).toContain('.gitignore')
    expect(files).toContain('package.json')
    expect(files).toContain(join('public', '_headers'))
    expect(files).toContain('.bun-version')
    expect(files.some(file => file.endsWith('.tmpl'))).toBe(false)
    for (const file of files) expect(read(file)).not.toMatch(/\{\{[a-zA-Z]+\}\}/)
  })

  test('pins kithtown to this version and names the Worker after the domain', () => {
    const { read } = site()
    const pkg = JSON.parse(read('package.json')) as {
      name: string
      dependencies: Record<string, string>
    }
    expect(pkg.name).toBe('moves-town')
    expect(pkg.dependencies['kithtown']).toBe(VERSION)
    expect(read('wrangler.jsonc')).toContain('"name": "moves-town"')
    expect(read('wrangler.jsonc')).toContain('"pattern": "moves.town"')
    expect(read('astro.config.ts')).toContain("'https://moves.town'")
  })

  test('the header reads Reference, Build, Campaigns, in that order, inside the page shell', () => {
    const base = site().read(join('src', 'layouts', 'Base.astro'))
    const order = ['Reference', 'Build', 'Campaigns'].map(label =>
      base.indexOf(`label: '${label}'`)
    )
    expect(order.every(at => at > 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(base).toContain("from 'kithtown/ui/astro/page'")
    expect(base).toContain('<Footer slot="footer"')
    expect(base).not.toMatch(/position:\s*(fixed|sticky)/)
  })

  test('every top section has a page', () => {
    const { files } = site()
    for (const section of ['rules', 'build', 'campaigns']) {
      expect(files).toContain(join('src', 'pages', section, 'index.astro'))
    }
    expect(files).toContain(join('src', 'pages', '404.astro'))
  })

  test('refuses a folder that already holds something', () => {
    const dir = tempDir()
    writeFileSync(join(dir, 'keep.txt'), 'mine')
    expect(() =>
      scaffold(TEMPLATE, { dir, name: 'x.town', domain: 'x.town', kithtownVersion: '1' })
    ).toThrow('not empty')
  })

  test('writes into an empty folder that exists', () => {
    const dir = join(tempDir(), 'empty')
    mkdirSync(dir)
    expect(
      scaffold(TEMPLATE, { dir, name: 'x.town', domain: 'x.town', kithtownVersion: '1' }).length
    ).toBeGreaterThan(5)
  })

  test('CI runs the shared Test, Audit and Review at v1, and Deploy ships the Worker', () => {
    const { read } = site()
    const ci = read(join('.github', 'workflows', 'ci.yml'))
    for (const check of ['test', 'audit', 'review']) {
      expect(ci).toContain(`uses: jrvs-works/ci/.github/workflows/${check}.yml@v1`)
    }
    const deploy = read(join('.github', 'workflows', 'deploy.yml'))
    expect(deploy).toContain('name: "moves-town"')
    expect(deploy).toContain('health-url: https://moves.town/')
    expect(deploy).toContain('${{ vars.OP_ENVIRONMENT_ID }}')
    const dependabot = read(join('.github', 'dependabot.yml'))
    expect(dependabot).toContain('dependency-name: "kithtown"')
    // With no cooldown of its own, Dependabot holds every release back 3 days.
    expect(dependabot).toContain('exclude: ["kithtown", "@kithtown/*", "@randsum/*"]')
  })

  test('the gates cover build, Biome, typecheck and tests, and pre-push runs them', () => {
    const { read } = site()
    const gates = read('gates.config.ts')
    for (const id of ['build', 'biome', 'typecheck', 'test']) expect(gates).toContain(`id: '${id}'`)
    expect(read('lefthook.yml')).toContain('bun run check --fast')
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> }
    expect(pkg.scripts['check']).toContain('kithtown gates')
  })

  test("the site's Biome formats as this repo's does, so the template is already formatted", () => {
    const strip = (text: string): unknown => JSON.parse(text.replace(/^\s*\/\/.*$/gm, ''))
    type Config = { javascript: { formatter: Record<string, string> } }
    const ours = strip(
      readFileSync(join(import.meta.dir, '..', '..', '..', 'biome.json'), 'utf8')
    ) as Config
    const theirs = strip(site().read('biome.jsonc')) as Config
    expect(theirs.javascript.formatter).toEqual(ours.javascript.formatter)
  })

  test('the agent settings are the kithtown plugin baseline, and CLAUDE.md imports AGENTS.md', () => {
    const { read } = site()
    const baseline = readFileSync(
      join(import.meta.dir, '..', '..', '..', 'plugins', 'kithtown', 'base-settings.json'),
      'utf8'
    )
    expect(JSON.parse(read(join('.claude', 'settings.json')))).toEqual(JSON.parse(baseline))
    expect(read('CLAUDE.md')).toContain('@AGENTS.md')
    expect(read('AGENTS.md')).toContain('bun review-stamp stamp pass')
  })
})
