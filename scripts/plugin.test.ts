// The kithtown Claude Code plugin (plugins/kithtown): its manifests, the front
// matter Claude Code reads from each agent and skill, and the hooks run
// against throwaway repos.
import { afterAll, describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

const ROOT = join(import.meta.dir, '..')
const PLUGIN = join(ROOT, 'plugins/kithtown')
const HOOKS = join(PLUGIN, 'hooks')

const readJson = (path: string): Record<string, unknown> =>
  JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>

const frontMatter = (path: string): Record<string, string> => {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(readFileSync(path, 'utf8'))
  if (!match?.[1]) throw new Error(`${path} has no front matter`)
  const fields: Record<string, string> = {}
  for (const line of match[1].split('\n')) {
    const at = line.indexOf(':')
    if (at > 0) fields[line.slice(0, at).trim()] = line.slice(at + 1).trim()
  }
  return fields
}

const temps: string[] = []
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

/** A throwaway git repo with the given files. */
const repo = (files: Record<string, string> = {}): string => {
  const dir = mkdtempSync(join(tmpdir(), 'kithtown-plugin-'))
  temps.push(dir)
  spawnSync('git', ['init', '-q'], { cwd: dir })
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true })
    writeFileSync(join(dir, path), body)
  }
  return dir
}

const hook = (
  name: string,
  project: string,
  input: unknown = {},
  env: Record<string, string> = {}
): { status: number | null; stdout: string; stderr: string } => {
  const run = spawnSync('bash', [join(HOOKS, `${name}.sh`)], {
    input: JSON.stringify(input),
    env: {
      ...process.env,
      CLAUDE_PROJECT_DIR: project,
      KITHTOWN_HOOKS_OFF: '',
      CLAUDE_CODE_REMOTE: '',
      ...env
    },
    encoding: 'utf8'
  })
  return { status: run.status, stdout: run.stdout, stderr: run.stderr }
}

const edit = (file_path: string): unknown => ({ tool_name: 'Edit', tool_input: { file_path } })

describe('manifests', () => {
  test('the marketplace lists the plugin at its folder', () => {
    const market = readJson(join(ROOT, '.claude-plugin/marketplace.json'))
    expect(market.name).toBe('kithtown')
    const plugins = market.plugins as { name: string; source: string }[]
    expect(plugins).toContainEqual(
      expect.objectContaining({ name: 'kithtown', source: './plugins/kithtown' })
    )
  })

  test('plugin and marketplace versions agree', () => {
    const plugin = readJson(join(PLUGIN, '.claude-plugin/plugin.json'))
    const market = readJson(join(ROOT, '.claude-plugin/marketplace.json'))
    expect(plugin.name).toBe('kithtown')
    expect(plugin.version).toMatch(/^\d+\.\d+\.\d+$/)
    expect((market.metadata as { version: string }).version).toBe(plugin.version as string)
  })

  test('base settings enable this plugin from this marketplace', () => {
    const base = readJson(join(PLUGIN, 'base-settings.json'))
    expect(base.enabledPlugins).toEqual({ 'kithtown@kithtown': true })
    expect(base.extraKnownMarketplaces).toEqual({
      kithtown: { source: { source: 'github', repo: 'kith-town/kith-town' } }
    })
  })

  test('every hook command names a script that exists', () => {
    const text = readFileSync(join(HOOKS, 'hooks.json'), 'utf8')
    const scripts = [...text.matchAll(/hooks\/([\w-]+\.sh)/g)].map(m => m[1])
    expect(scripts.length).toBe(4)
    for (const script of scripts) expect(readdirSync(HOOKS)).toContain(script as string)
  })
})

describe('agents and skills', () => {
  const agents = readdirSync(join(PLUGIN, 'agents'))
  const skills = readdirSync(join(PLUGIN, 'skills'))

  test.each(agents)('agent %s names itself and says when to use it', file => {
    const fields = frontMatter(join(PLUGIN, 'agents', file))
    expect(fields.name).toBe(file.replace(/\.md$/, ''))
    expect(fields.description?.startsWith('Use ')).toBe(true)
  })

  test.each(skills)('skill %s names itself and says when to use it', dir => {
    const fields = frontMatter(join(PLUGIN, 'skills', dir, 'SKILL.md'))
    expect(fields.name).toBe(dir)
    expect(fields.description?.startsWith('Use ')).toBe(true)
  })

  test('the plan’s set is all there', () => {
    expect(agents.sort()).toEqual(['design-reviewer.md', 'gate-fixer.md', 'rules-lookup.md'])
    expect(skills.sort()).toEqual(['open-pr', 'site-ops', 'stack'])
  })
})

describe('guard-generated', () => {
  const project = repo({
    '.claude/generated-paths':
      '# extra\n*/schemas/*.json\n/gen/*\n!/lib/dist/keep.js # hand-written\n'
  })

  test.each([
    'bun.lock',
    'packages/ui/dist/index.js',
    'node_modules/lit/index.js',
    'src/games/fate.generated.ts',
    'src/routeTree.gen.ts',
    'worker-configuration.d.ts',
    'tsconfig.tsbuildinfo'
  ])('blocks %s', path => {
    const run = hook('guard-generated', project, edit(join(project, path)))
    expect(run.status).toBe(2)
    expect(run.stderr).toContain(path)
  })

  test('blocks repo patterns from .claude/generated-paths, anchored at the repo root', () => {
    for (const path of ['packages/ref/schemas/chassis.json', 'gen/a.ts']) {
      const run = hook('guard-generated', project, edit(join(project, path)))
      expect(run.status).toBe(2)
      expect(run.stderr).toContain('generated-paths')
    }
    expect(hook('guard-generated', project, edit(join(project, 'src/gen/a.ts'))).status).toBe(0)
  })

  test('lets an exempted path through', () => {
    expect(hook('guard-generated', project, edit(join(project, 'lib/dist/keep.js'))).status).toBe(0)
  })

  test('never matches a directory above the repo, and lets files outside any repo through', () => {
    const parent = mkdtempSync(join(tmpdir(), 'kithtown-plugin-'))
    temps.push(parent)
    const nested = join(parent, 'dist', 'node_modules', 'checkout')
    mkdirSync(nested, { recursive: true })
    expect(hook('guard-generated', nested, edit(join(parent, 'dist/scratch.ts'))).status).toBe(0)
    spawnSync('git', ['init', '-q'], { cwd: nested })
    expect(hook('guard-generated', nested, edit(join(nested, 'src/index.ts'))).status).toBe(0)
    expect(hook('guard-generated', nested, edit(join(nested, 'dist/index.js'))).status).toBe(2)
  })

  test('guards a project that is not a git checkout', () => {
    const plain = mkdtempSync(join(tmpdir(), 'kithtown-plugin-'))
    temps.push(plain)
    expect(hook('guard-generated', plain, edit(join(plain, 'bun.lock'))).status).toBe(2)
    expect(hook('guard-generated', plain, edit(join(plain, 'src/a.ts'))).status).toBe(0)
  })

  test('matches through a symlinked path to the repo', () => {
    const links = mkdtempSync(join(tmpdir(), 'kithtown-plugin-'))
    temps.push(links)
    spawnSync('ln', ['-s', project, join(links, 'via')])
    expect(hook('guard-generated', project, edit(join(links, 'via/gen/a.ts'))).status).toBe(2)
    expect(hook('guard-generated', project, edit(join(links, 'via/lib/dist/keep.js'))).status).toBe(
      0
    )
  })

  test('anchors at a worktree nested in the project, and reads its own list', () => {
    const worktree = join(project, '.claude/worktrees/feat')
    mkdirSync(join(worktree, '.claude'), { recursive: true })
    spawnSync('git', ['init', '-q'], { cwd: worktree })
    writeFileSync(join(worktree, '.claude/generated-paths'), '/gen/*\n/src/#generated/*\n')
    expect(hook('guard-generated', project, edit(join(worktree, 'gen/a.ts'))).status).toBe(2)
    expect(
      hook('guard-generated', project, edit(join(worktree, 'src/#generated/a.ts'))).status
    ).toBe(2)
    expect(hook('guard-generated', project, edit(join(worktree, 'src/a.ts'))).status).toBe(0)
  })

  test('reads the path with Bun when jq is missing', () => {
    const bin = mkdtempSync(join(tmpdir(), 'kithtown-plugin-'))
    temps.push(bin)
    for (const tool of ['bun', 'bash', 'dirname', 'basename', 'cat', 'git']) {
      const where = spawnSync('bash', ['-c', `command -v ${tool}`], {
        encoding: 'utf8'
      }).stdout.trim()
      spawnSync('ln', ['-s', where, join(bin, tool)])
    }
    const run = hook('guard-generated', project, edit(join(project, 'bun.lock')), { PATH: bin })
    expect(run.status).toBe(2)
  })

  test('says so when it cannot read the edit', () => {
    const bin = mkdtempSync(join(tmpdir(), 'kithtown-plugin-'))
    temps.push(bin)
    for (const tool of ['bash', 'dirname']) {
      const where = spawnSync('bash', ['-c', `command -v ${tool}`], {
        encoding: 'utf8'
      }).stdout.trim()
      spawnSync('ln', ['-s', where, join(bin, tool)])
    }
    const run = hook('guard-generated', project, edit('bun.lock'), { PATH: bin })
    expect(run.status).toBe(0)
    expect(run.stdout).toContain('systemMessage')
  })

  test('lets source through', () => {
    expect(hook('guard-generated', project, edit(join(project, 'src/index.ts'))).status).toBe(0)
  })

  test('stands aside for the repo’s own hook and for KITHTOWN_HOOKS_OFF', () => {
    const own = repo({ '.claude/hooks/guard-generated.sh': 'exit 0\n' })
    expect(hook('guard-generated', own, edit('bun.lock')).status).toBe(0)
    const off = { KITHTOWN_HOOKS_OFF: 'typecheck,guard-generated' }
    expect(hook('guard-generated', project, edit('bun.lock'), off).status).toBe(0)
    expect(
      hook('guard-generated', project, edit('bun.lock'), { KITHTOWN_HOOKS_OFF: 'all' }).status
    ).toBe(0)
  })

  test('still honours the pre-rename SRDTOWN_HOOKS_OFF', () => {
    const off = { KITHTOWN_HOOKS_OFF: '', SRDTOWN_HOOKS_OFF: 'guard-generated' }
    expect(hook('guard-generated', project, edit('bun.lock'), off).status).toBe(0)
  })
})

describe('typecheck', () => {
  const script = (body: string): Record<string, string> => ({
    'package.json': JSON.stringify({ name: 'x', scripts: { typecheck: body } }),
    'node_modules/.keep': '',
    'src/a.ts': 'export const a = 1\n'
  })

  test('reports a failing typecheck after a .ts edit', () => {
    const project = repo(script('echo broken-types >&2; exit 1'))
    const run = hook('typecheck', project, edit(join(project, 'src/a.ts')))
    expect(run.status).toBe(2)
    expect(run.stderr).toContain('broken-types')
  })

  test('is silent when it passes', () => {
    const project = repo(script('exit 0'))
    const run = hook('typecheck', project, edit(join(project, 'src/a.ts')))
    expect(run.status).toBe(0)
    expect(run.stderr).toBe('')
  })

  test('skips files that cannot change a type, and repos with no typecheck script', () => {
    const failing = repo(script('exit 1'))
    expect(hook('typecheck', failing, edit(join(failing, 'README.md'))).status).toBe(0)
    const none = repo({ 'package.json': '{"name":"x"}' })
    expect(hook('typecheck', none, edit(join(none, 'a.ts'))).status).toBe(0)
  })

  test('reports a failed install once, then stands aside', () => {
    const project = repo({
      'package.json': JSON.stringify({
        name: 'x',
        scripts: { typecheck: 'exit 1' },
        dependencies: { y: 'file:./missing' }
      }),
      'src/a.ts': ''
    })
    const env = { TMPDIR: mkdtempSync(join(tmpdir(), 'kithtown-plugin-')) }
    temps.push(env.TMPDIR)
    const first = hook('typecheck', project, edit(join(project, 'src/a.ts')), env)
    expect(first.status).toBe(2)
    expect(first.stderr).toContain('bun install --frozen-lockfile failed')
    expect(hook('typecheck', project, edit(join(project, 'src/a.ts')), env).status).toBe(0)
  })

  test('ignores a .ts file outside the project and any checkout', () => {
    const project = repo(script('exit 1'))
    const elsewhere = mkdtempSync(join(tmpdir(), 'kithtown-plugin-'))
    temps.push(elsewhere)
    writeFileSync(join(elsewhere, 'scratch.ts'), '')
    expect(hook('typecheck', project, edit(join(elsewhere, 'scratch.ts'))).status).toBe(0)
  })

  test('stands aside when turned off', () => {
    const project = repo(script('exit 1'))
    const off = { KITHTOWN_HOOKS_OFF: 'typecheck' }
    expect(hook('typecheck', project, edit(join(project, 'src/a.ts')), off).status).toBe(0)
  })
})

describe('session-start', () => {
  test('never fails, with or without a package.json', () => {
    expect(hook('session-start', repo()).status).toBe(0)
    const project = repo({ 'package.json': '{"name":"x","packageManager":"bun@0.0.1+sha512.ab"}' })
    const run = hook('session-start', project)
    expect(run.status).toBe(0)
    expect(run.stdout).toContain('pins 0.0.1.')
  })

  test('installs when bun.lock changed, and stamps the lockfile hash', () => {
    const project = repo({
      'y/package.json': '{"name":"y","version":"1.0.0"}',
      'package.json': '{"name":"x","dependencies":{"y":"file:./y"}}'
    })
    spawnSync('bun', ['install'], { cwd: project })
    rmSync(join(project, 'node_modules'), { recursive: true, force: true })
    const run = hook('session-start', project)
    expect(run.stdout).toContain('dependencies installed')
    expect(run.status).toBe(0)
    expect(readFileSync(join(project, 'node_modules/.kithtown-lockhash'), 'utf8').trim()).toMatch(
      /^[0-9a-f]{64}$/
    )
  })

  test('reinstalls when node_modules is there but bun.lock moved on', () => {
    const project = repo({
      'y/package.json': '{"name":"y","version":"1.0.0"}',
      'package.json': '{"name":"x","dependencies":{"y":"file:./y"}}'
    })
    spawnSync('bun', ['install'], { cwd: project })
    writeFileSync(join(project, 'node_modules/.kithtown-lockhash'), 'stale\n')
    const run = hook('session-start', project)
    expect(run.stdout).toContain('dependencies installed')
    expect(readFileSync(join(project, 'node_modules/.kithtown-lockhash'), 'utf8')).not.toContain(
      'stale'
    )
    expect(hook('session-start', project).stdout).not.toContain('installing')
  })

  test('runs for each checkout in a folder of checkouts', () => {
    const folder = mkdtempSync(join(tmpdir(), 'kithtown-multi-'))
    temps.push(folder)
    const one = repo({ 'package.json': '{"name":"x","packageManager":"bun@0.0.1"}' })
    spawnSync('mv', [one, join(folder, 'one')])
    const two = repo({
      'package.json': '{"name":"y","packageManager":"bun@0.0.1"}',
      '.claude/settings.json': '{"env":{"KITHTOWN_HOOKS_OFF":"session-start"}}'
    })
    spawnSync('mv', [two, join(folder, 'two')])
    const run = hook('session-start', folder, {}, { KITHTOWN_FAN_OUT: '1' })
    expect(run.status).toBe(0)
    expect(run.stdout).toContain('[kithtown] one: Bun')
    // Only in a cloud session or on opt-in: a laptop's ~/code is left alone.
    expect(hook('session-start', folder).stdout).toBe('')
    expect(run.stdout).not.toContain('two:')
    const late = hook(
      'session-start',
      folder,
      {},
      { KITHTOWN_FAN_OUT: '1', KITHTOWN_FAN_OUT_BUDGET: '10' }
    )
    expect(late.stdout).toContain('one: skipped, out of session-start time')
  })

  test('leaves a checkout with its own hook alone, with a note, in a folder of checkouts', () => {
    const folder = mkdtempSync(join(tmpdir(), 'kithtown-multi-'))
    temps.push(folder)
    const own = repo({
      'package.json': '{"name":"x"}',
      '.claude/hooks/session-start.sh': 'echo ran\n'
    })
    spawnSync('mv', [own, join(folder, 'own')])
    const run = hook('session-start', folder, {}, { CLAUDE_CODE_REMOTE: 'true' })
    expect(run.stdout).toContain('own: has its own .claude/hooks/session-start.sh')
    expect(run.stdout).not.toContain('ran')
  })

  test('a folder inside a checkout is that checkout, not a folder of checkouts', () => {
    const project = repo({ 'package.json': '{"name":"x","packageManager":"bun@0.0.1"}' })
    mkdirSync(join(project, 'docs'))
    expect(hook('session-status', join(project, 'docs')).stdout).toContain('[status] branch:')
  })

  test('stands aside for the repo’s own hook', () => {
    const project = repo({
      'package.json': '{"name":"x","packageManager":"bun@0.0.1"}',
      '.claude/hooks/session-start.sh': 'exit 0\n'
    })
    expect(hook('session-start', project).stdout).toBe('')
  })

  describe('pinned binaries', () => {
    const OS = process.platform === 'darwin' ? 'darwin' : 'linux'
    const ARCH = process.arch === 'arm64' ? 'aarch64' : 'x64'

    /** A fake Bun 0.0.1 release zip served from a folder, and its sha256. */
    const release = (): { url: string; sha: string } => {
      const dir = mkdtempSync(join(tmpdir(), 'kithtown-release-'))
      temps.push(dir)
      mkdirSync(join(dir, `bun-${OS}-${ARCH}`))
      writeFileSync(join(dir, `bun-${OS}-${ARCH}/bun`), '#!/bin/sh\necho 0.0.1\n')
      mkdirSync(join(dir, 'bun-v0.0.1'))
      spawnSync(
        'zip',
        ['-qr', join(dir, `bun-v0.0.1/bun-${OS}-${ARCH}.zip`), `bun-${OS}-${ARCH}`],
        {
          cwd: dir
        }
      )
      const sha = createHash('sha256')
        .update(readFileSync(join(dir, `bun-v0.0.1/bun-${OS}-${ARCH}.zip`)))
        .digest('hex')
      return { url: `file://${dir}`, sha }
    }

    const run = (sha: string, url: string) => {
      const home = mkdtempSync(join(tmpdir(), 'kithtown-home-'))
      temps.push(home)
      const envFile = join(home, 'env')
      writeFileSync(envFile, '')
      const project = repo({
        'package.json': '{"name":"x","packageManager":"bun@0.0.1"}',
        '.claude/pins': `# pins\nbun-0.0.1-${OS}-${ARCH} ${sha}\n`
      })
      const result = hook(
        'session-start',
        project,
        {},
        {
          HOME: home,
          CLAUDE_ENV_FILE: envFile,
          KITHTOWN_BUN_RELEASES: url
        }
      )
      return { ...result, env: readFileSync(envFile, 'utf8'), home }
    }

    test('installs the pinned Bun when its sha256 is the recorded one', () => {
      const { url, sha } = release()
      const result = run(sha, url)
      expect(result.status).toBe(0)
      expect(result.stdout).toContain('Bun 0.0.1 is now first on PATH')
      expect(result.env).toContain(`${result.home}/.local/share/kithtown-bun/0.0.1`)
    })

    test('refuses a download whose sha256 is not the recorded one', () => {
      const { url } = release()
      const result = run('0'.repeat(64), url)
      expect(result.status).toBe(0)
      expect(result.stdout).toContain('refusing to install it')
      expect(result.env).toBe('')
    })

    test('in a folder of checkouts, sets PATH only when they agree on a Bun', () => {
      const { url, sha } = release()
      const home = mkdtempSync(join(tmpdir(), 'kithtown-home-'))
      temps.push(home)
      const folder = mkdtempSync(join(tmpdir(), 'kithtown-multi-'))
      temps.push(folder)
      const pinned = repo({
        'package.json': '{"name":"x","packageManager":"bun@0.0.1"}',
        '.claude/pins': `bun-0.0.1-${OS}-${ARCH} ${sha}\n`
      })
      spawnSync('mv', [pinned, join(folder, 'a')])
      const env = { HOME: home, KITHTOWN_BUN_RELEASES: url, KITHTOWN_FAN_OUT: '1' }
      const envFile = join(home, 'env')

      writeFileSync(envFile, '')
      hook('session-start', folder, {}, { ...env, CLAUDE_ENV_FILE: envFile })
      expect(readFileSync(envFile, 'utf8')).toContain('kithtown-bun/0.0.1-')

      const system = spawnSync('bun', ['--version'], { encoding: 'utf8' }).stdout.trim()
      const other = repo({ 'package.json': `{"name":"y","packageManager":"bun@${system}"}` })
      spawnSync('mv', [other, join(folder, 'b')])
      writeFileSync(envFile, '')
      const run = hook('session-start', folder, {}, { ...env, CLAUDE_ENV_FILE: envFile })
      expect(readFileSync(envFile, 'utf8')).toBe('')
      expect(run.stdout).toContain('pin different Buns')
      expect(run.stdout).toContain('a: export PATH=')
    })

    test('fetches nothing for a version with no recorded hash', () => {
      const project = repo({
        'package.json': '{"name":"x","packageManager":"bun@0.0.1"}',
        '.claude/pins': 'bun-9.9.9-linux-x64 abc\n'
      })
      const result = hook(
        'session-start',
        project,
        {},
        { KITHTOWN_BUN_RELEASES: 'file:///nonexistent' }
      )
      expect(result.stdout).toContain('pins 0.0.1.')
      expect(result.stdout).not.toContain('Installing')
    })
  })
})

describe('session-status', () => {
  const git = (cwd: string, ...args: string[]) =>
    spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
      cwd,
      encoding: 'utf8'
    })

  /** A clone of a throwaway origin, on `feature`, one commit ahead of main. */
  const clone = (files: Record<string, string> = {}): string => {
    const origin = repo({ 'a.txt': 'a\n' })
    git(origin, 'checkout', '-q', '-b', 'main')
    git(origin, 'add', '.')
    git(origin, 'commit', '-qm', 'a')
    git(origin, 'checkout', '-q', '-b', 'feature')
    const dir = mkdtempSync(join(tmpdir(), 'kithtown-clone-'))
    temps.push(dir)
    // Single-branch, as cloud sessions clone: its refspec covers no main.
    git(tmpdir(), 'clone', '-q', '--single-branch', '--branch', 'feature', origin, dir)
    git(dir, 'remote', 'set-url', 'origin', origin)
    for (const [path, body] of Object.entries(files)) {
      mkdirSync(join(dir, path, '..'), { recursive: true })
      writeFileSync(join(dir, path), body)
    }
    writeFileSync(join(dir, 'b.txt'), 'b\n')
    git(dir, 'add', '.')
    git(dir, 'commit', '-qm', 'b')
    return dir
  }

  /** A PATH whose `gh` prints `out` and exits `code`. */
  const ghStub = (out: string, code = 0): string => {
    const bin = mkdtempSync(join(tmpdir(), 'kithtown-gh-'))
    temps.push(bin)
    writeFileSync(join(bin, 'out'), out ? `${out}\n` : '')
    writeFileSync(join(bin, 'gh'), `#!/bin/sh\ncat '${join(bin, 'out')}'\nexit ${code}\n`)
    spawnSync('chmod', ['+x', join(bin, 'gh')])
    return `${bin}:${process.env.PATH}`
  }

  test('prints the branch, ahead/behind main and the open PR', () => {
    const run = hook(
      'session-status',
      clone(),
      {},
      { PATH: ghStub('#7 feat: x → main https://x\nmain') }
    )
    expect(run.status).toBe(0)
    expect(run.stdout).toContain('[status] branch: feature')
    expect(run.stdout).toContain('vs origin/main (the PR')
    expect(run.stdout).toContain('1 ahead, 0 behind')
    expect(run.stdout).toContain('open PR: #7 feat: x')
    expect(run.stdout).not.toContain('nightly')
  })

  test('reports the nightly when the repo has one', () => {
    const project = clone({ '.github/workflows/e2e-nightly.yml': 'name: n\n' })
    const run = hook(
      'session-status',
      project,
      {},
      { PATH: ghStub('success 2026-12-16 https://run') }
    )
    expect(run.stdout).toContain('nightly (e2e-nightly.yml): success 2026-12-16')
  })

  test('a failing gh reads as unavailable, and KITHTOWN_BASE wins', () => {
    const run = hook(
      'session-status',
      clone(),
      {},
      { PATH: ghStub('', 1), KITHTOWN_BASE: 'origin/main' }
    )
    expect(run.status).toBe(0)
    expect(run.stdout).toContain('vs origin/main (from $KITHTOWN_BASE')
    expect(run.stdout).toContain('open PR: unavailable')
  })

  test('reports each checkout in a folder of checkouts', () => {
    const folder = mkdtempSync(join(tmpdir(), 'kithtown-multi-'))
    temps.push(folder)
    const one = clone({ 'package.json': '{"name":"one"}' })
    spawnSync('mv', [one, join(folder, 'one')])
    mkdirSync(join(folder, 'notes'))
    const run = hook('session-status', folder, {}, { PATH: ghStub('', 1), KITHTOWN_FAN_OUT: '1' })
    expect(run.status).toBe(0)
    expect(run.stdout).toContain('[status] one: branch: feature')
    expect(run.stdout).not.toContain('notes')
  })

  test('takes each checkout’s base from its own settings, not the parent’s', () => {
    const folder = mkdtempSync(join(tmpdir(), 'kithtown-multi-'))
    temps.push(folder)
    const one = clone({ 'package.json': '{"name":"one"}' })
    spawnSync('mv', [one, join(folder, 'one')])
    const run = hook(
      'session-status',
      folder,
      {},
      {
        PATH: ghStub('', 1),
        KITHTOWN_FAN_OUT: '1',
        KITHTOWN_BASE: 'develop'
      }
    )
    expect(run.stdout).toContain('one: vs origin/main')
  })

  test('says so with no origin, and stands aside when turned off', () => {
    expect(hook('session-status', repo()).stdout).toContain('no origin remote')
    expect(
      hook('session-status', clone(), {}, { KITHTOWN_HOOKS_OFF: 'session-status' }).stdout
    ).toBe('')
  })
})

test('hook scripts are executable', () => {
  for (const file of readdirSync(HOOKS).filter(f => f.endsWith('.sh') && f !== 'lib.sh')) {
    const mode = spawnSync('test', ['-x', join(HOOKS, file)]).status
    expect(mode).toBe(0)
  }
})
