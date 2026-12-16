import { afterAll, describe, expect, test } from 'bun:test'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  baseMigrations,
  blobId,
  builtinProblems,
  gatesConfigProblems,
  type Git,
  lineCount,
  listedPaths,
  main,
  migrationProblems,
  runBuiltin,
  runFileSize,
  runMigrations,
  runTestLayout,
  scannedFiles,
  scriptDrift,
  siblingTests,
  sizeProblems,
  strayTests,
  withoutComments,
  readWorkspaces
} from '../src/index'

const temps: string[] = []
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

/** A folder holding `files`; with `git`, a repository that tracks them. */
function tree(files: Record<string, string>, git = false): string {
  const root = mkdtempSync(join(tmpdir(), 'gates-checks-'))
  temps.push(root)
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), body)
  }
  if (git) {
    execFileSync('git', ['init', '-q'], { cwd: root })
    execFileSync('git', ['add', '-A'], { cwd: root })
  }
  return root
}

const collect = (): {
  lines: string[]
  io: { log: (l: string) => void; error: (l: string) => void }
} => {
  const lines: string[] = []
  return { lines, io: { log: l => lines.push(l), error: l => lines.push(l) } }
}

describe('migrations', () => {
  const CREATE = 'create table a (id text primary key);\n'
  const base = new Map([['0001_a.sql', blobId(CREATE)]])
  const head = (extra: Record<string, string> = {}): Map<string, string> =>
    new Map(Object.entries({ '0001_a.sql': CREATE, ...extra }))

  test('blobId is the id git gives the file', () => {
    const id = execFileSync('git', ['hash-object', '--stdin'], { input: CREATE, encoding: 'utf8' })
    expect(blobId(CREATE)).toBe(id.trim())
  })

  test('an untouched history with a new, higher migration passes', () => {
    expect(migrationProblems(base, head({ '0002_b.sql': 'create table b (id text);' }))).toEqual([])
  })

  test('an edited or deleted migration from the branch fails', () => {
    expect(migrationProblems(base, new Map([['0001_a.sql', `${CREATE}select 1;`]]))).toEqual([
      '0001_a.sql is on main and was changed'
    ])
    expect(migrationProblems(base, new Map([['0002_b.sql', 'select 1;']]), 'prod')).toEqual([
      '0001_a.sql is on prod but not here: it was deleted, or this branch is behind (merge origin/prod)'
    ])
  })

  test('a low or reused number and a bad name fail', () => {
    const later = new Map([...base, ['0005_e.sql', blobId('select 1;')]])
    expect(
      migrationProblems(
        later,
        new Map([
          ['0001_a.sql', CREATE],
          ['0005_e.sql', 'select 1;'],
          ['0003_c.sql', 'select 1;'],
          ['0006_f.sql', 'select 1;'],
          ['0006_g.sql', 'select 1;'],
          ['0005_h.sql', 'select 1;'],
          ['b.sql', 'select 1;']
        ])
      )
    ).toEqual([
      "0003_c.sql is new but numbered at or below main's highest (5)",
      "0006_g.sql reuses 0006_f.sql's number 0006",
      "0005_h.sql reuses 0005_e.sql's number 0005",
      "0005_h.sql is new but numbered at or below main's highest (5)",
      'b.sql is not named NNNN_snake_case.sql'
    ])
  })

  test('merged migrations are never judged by name or number', () => {
    const merged = new Map([
      ['init.sql', blobId('select 1;')],
      ['0007_a.sql', blobId('select 2;')],
      ['0007_b.sql', blobId('select 3;')]
    ])
    const same = new Map([
      ['init.sql', 'select 1;'],
      ['0007_a.sql', 'select 2;'],
      ['0007_b.sql', 'select 3;']
    ])
    expect(migrationProblems(merged, same)).toEqual([])
  })

  test('comments are read as SQL reads them', () => {
    expect(withoutComments("insert into t values ('a--b'); drop table u;")).toContain(
      'drop table u'
    )
    expect(withoutComments('/* we used to drop table x */ select 1;')).not.toContain('drop')
    expect(
      migrationProblems(base, head({ '0002_b.sql': "insert into t values ('rename me');" }))
    ).toEqual([])
    const hidden = '/*\n-- contract: todo\n*/ drop table users;'
    expect(migrationProblems(base, head({ '0002_b.sql': hidden }))).toHaveLength(1)
    expect(
      migrationProblems(base, head({ '0002_b.sql': "select 'a--b'; drop table u;" }))
    ).toHaveLength(1)
  })

  test('a merged migration whose bytes git filters is asked of git, not called changed', () => {
    const crlf = CREATE.replace('\n', '\r\n')
    const filtered = (_name: string, text: string): string => blobId(text.replace(/\r\n/g, '\n'))
    expect(migrationProblems(base, new Map([['0001_a.sql', crlf]]), 'main', filtered)).toEqual([])
  })

  test.each([
    'drop table a;',
    'DROP VIEW v;',
    'alter table a drop column b;',
    'alter table a rename to b;'
  ])('a destructive new migration needs a contract line: %s', sql => {
    expect(migrationProblems(base, head({ '0002_b.sql': sql }))).toHaveLength(1)
    const stated = `-- contract: no Worker since 4.5.0 reads it\n${sql}`
    expect(migrationProblems(base, head({ '0002_b.sql': stated }))).toEqual([])
  })

  test('an index drop and the words in a comment pass', () => {
    const sql = '-- we never drop table rows\ndrop index a_by_b;\nalter table a add column c text;'
    expect(migrationProblems(base, head({ '0002_b.sql': sql }))).toEqual([])
  })

  test('a missing ref is fetched in a shallow clone only', () => {
    const run = (shallow: string): string[] => {
      const calls: string[] = []
      const git: Git = args => {
        calls.push(args.join(' '))
        if (args[1] === '--is-shallow-repository') return { ok: true, out: shallow }
        return { ok: args[0] !== 'rev-parse', out: '' }
      }
      baseMigrations(git, 'db')
      return calls.map(call => call.split(' ')[0] ?? '')
    }
    expect(run('true')).toEqual(['rev-parse', 'rev-parse', 'fetch', 'ls-tree'])
    expect(run('false')).toEqual(['rev-parse', 'rev-parse', 'ls-tree'])
  })

  test('a first migration numbered 0000 passes on a branch without the folder', () => {
    expect(migrationProblems(new Map(), new Map([['0000_init.sql', CREATE]]))).toEqual([])
  })

  test('only .sql files on the branch count', () => {
    const git: Git = () => ({
      ok: true,
      out: `100644 blob ${'a'.repeat(40)}\tdb/0001_a.sql\u0000100644 blob ${'b'.repeat(40)}\tdb/README.md\0`
    })
    expect([...(baseMigrations(git, 'db')?.keys() ?? [])]).toEqual(['0001_a.sql'])
  })

  test('runMigrations reads the folder against the branch', () => {
    const root = tree({ 'db/0001_a.sql': CREATE, 'db/0002_b.sql': 'select 1;' })
    const listing =
      (blob: string): Git =>
      args =>
        args[0] === 'ls-tree'
          ? { ok: true, out: `100644 blob ${blob}\tdb/0001_a.sql\0` }
          : { ok: true, out: '' }
    const pass = collect()
    expect(runMigrations(root, { dir: 'db' }, pass.io, listing(blobId(CREATE)))).toBe(0)
    expect(pass.lines[0]).toContain('1 new')
    const fail = collect()
    expect(runMigrations(root, { dir: 'db' }, fail.io, listing('0'.repeat(40)))).toBe(1)
    expect(fail.lines).toContain('  0001_a.sql is on main and was changed')
  })

  test('an unreadable branch skips locally and fails in CI; a first migration passes; no folder fails', () => {
    const root = tree({ 'db/0001_a.sql': CREATE })
    const none: Git = () => ({ ok: false, out: '' })
    expect(runMigrations(root, { dir: 'db' }, { ...collect().io, ci: false }, none)).toBe(0)
    expect(runMigrations(root, { dir: 'db' }, { ...collect().io, ci: true }, none)).toBe(1)
    const empty: Git = () => ({ ok: true, out: '' })
    expect(runMigrations(root, { dir: 'db' }, collect().io, empty)).toBe(0)
    expect(runMigrations(root, { dir: 'nope' }, collect().io, empty)).toBe(1)
  })
})

describe('file-size', () => {
  const lines = (n: number): string => 'x\n'.repeat(n)

  test('scans shipped and tooling source; not tests, e2e, harnesses or generated', () => {
    expect(
      scannedFiles([
        'apps/web/src/Card.tsx',
        'tools/check.ts',
        'apps/web/public/sw.js',
        'apps/b/src/__tests__/Card.test.tsx',
        'apps/b/e2e/flow.e2e.ts',
        'apps/web/test/harness.ts',
        'apps/web/convex/_generated/api.js',
        'packages/a/lib/generated/registry.ts',
        'apps/web/src/routeTree.gen.ts',
        'packages/client/src/v1.generated.ts',
        'apps/web/src/env.d.ts',
        'apps/web/src/styles.css'
      ])
    ).toEqual(['apps/web/src/Card.tsx', 'tools/check.ts', 'apps/web/public/sw.js'])
  })

  test('counts lines as wc -l does, plus an unterminated last line', () => {
    expect(lineCount('')).toBe(0)
    expect(lineCount('a\nb\n')).toBe(2)
    expect(lineCount('a\nb')).toBe(2)
  })

  test('holds new files to the limit and old ones at their size, both ways', () => {
    expect(sizeProblems(new Map([['a.ts', 600]]), 600)).toEqual([])
    expect(sizeProblems(new Map([['a.ts', 601]]), 600)).toEqual([
      'a.ts is 601 lines, over the 600-line limit. Split it into modules; never add an overBudget entry.'
    ])
    expect(sizeProblems(new Map([['big.ts', 901]]), 600, { 'big.ts': 900 })).toEqual([
      'big.ts is 901 lines, over the 900 it is held at. Split it; never raise its overBudget entry.'
    ])
    expect(sizeProblems(new Map([['big.ts', 850]]), 600, { 'big.ts': 900 })).toEqual([
      'big.ts is 850 lines, under the 900 it is held at. Lower its overBudget entry to 850.'
    ])
    expect(sizeProblems(new Map(), 600, { 'gone.ts': 700 })).toEqual([
      'overBudget names gone.ts, which is not a scanned file. Delete the entry.'
    ])
    expect(sizeProblems(new Map([['s.ts', 600]]), 600, { 's.ts': 700 })).toEqual([
      's.ts is 600 lines, within the 600-line limit. Delete its overBudget entry (700).'
    ])
  })

  test('runFileSize reads what git sees, untracked files too', () => {
    const root = tree({ 'src/ok.ts': lines(10), 'src/__tests__/long.test.ts': lines(99) }, true)
    writeFileSync(join(root, 'src/new.ts'), lines(11))
    const out = collect()
    expect(runFileSize(root, { max: 10, floor: 1 }, out.io)).toBe(1)
    expect(out.lines).toEqual([
      'file-size: 1 problem(s):',
      '  src/new.ts is 11 lines, over the 10-line limit. Split it into modules; never add an overBudget entry.'
    ])
    expect(
      runFileSize(root, { max: 10, floor: 1, overBudget: { 'src/new.ts': 11 } }, collect().io)
    ).toBe(0)
  })

  test('a scan under its floor fails', () => {
    const root = tree({ 'src/ok.ts': lines(1) }, true)
    const out = collect()
    expect(runFileSize(root, { max: 10, floor: 5 }, out.io)).toBe(1)
    expect(out.lines.join('\n')).toContain('scanned 1 files, expected at least 5')
  })
})

describe('test-layout', () => {
  test('flags every name bun test runs that is not *.test.ts(x)', () => {
    expect(
      strayTests([
        'a/__tests__/a.spec.ts',
        'a/__tests__/b_test.ts',
        'a/__tests__/c.test.mts',
        'a/__tests__/d.test.ts',
        'a/__tests__/e.test.tsx',
        'a/e2e/flow.e2e.ts',
        'a/src/spec.ts'
      ])
    ).toEqual(['a/__tests__/a.spec.ts', 'a/__tests__/b_test.ts', 'a/__tests__/c.test.mts'])
  })

  test('flags a test with no __tests__ folder in its path', () => {
    expect(
      siblingTests(['a/foo.test.ts', 'a/__tests__/bar.test.ts', 'b/x/__tests__/d/baz.test.tsx'])
    ).toEqual(['a/foo.test.ts'])
  })

  test('names every other test script and passes the one script or none', () => {
    expect(
      scriptDrift(
        [
          { dir: 'apps/a', script: 'bun test' },
          { dir: 'apps/b', script: 'bun test --x' },
          { dir: 'packages/p', script: undefined }
        ],
        'bun test'
      )
    ).toEqual([`apps/b/package.json's test script is "bun test --x"`])
  })

  test('reads the workspaces the root manifest names', () => {
    const root = tree({
      'package.json': JSON.stringify({ workspaces: { packages: ['apps/*', 'tools', 'none'] } }),
      'apps/b/package.json': '{}',
      'apps/a/package.json': '{}',
      'apps/c/README.md': '',
      'tools/package.json': '{}'
    })
    expect(readWorkspaces(root)).toEqual({
      dirs: ['apps/a', 'apps/b', 'tools'],
      problems: ['workspace pattern "none" is neither dir/* nor a folder with a package.json']
    })
  })

  test('runTestLayout fails a sibling test and a second script form, naming both', () => {
    const root = tree(
      {
        'package.json': JSON.stringify({ workspaces: ['apps/*'] }),
        'apps/a/package.json': JSON.stringify({ scripts: { test: 'bun test' } }),
        'apps/b/package.json': JSON.stringify({ scripts: { test: 'bun test --p' } }),
        'apps/a/__tests__/a.test.ts': '',
        'apps/a/src/Card.test.tsx': ''
      },
      true
    )
    const out = collect()
    expect(runTestLayout(root, { floor: 1, testScript: 'bun test' }, out.io)).toBe(1)
    expect(out.lines).toEqual([
      'test-layout: 2 problem(s):',
      '  apps/a/src/Card.test.tsx is outside a __tests__/ directory',
      `  apps/b/package.json's test script is "bun test --p"`
    ])
    expect(runTestLayout(root, { floor: 3 }, collect().io)).toBe(1)
  })
})

describe('builtins config', () => {
  test('names each missing or wrong option, and an unknown check', () => {
    expect(builtinProblems(undefined)).toEqual([])
    expect(
      builtinProblems({
        'file-size': { maxLines: 600, floor: 1, overBudget: { 'a.ts': 'x' } },
        migrations: {},
        'test-layout': { floor: -1 },
        lint: {}
      })
    ).toEqual([
      "builtins['file-size'].max must be a whole number",
      "builtins['file-size'].overBudget must map paths to whole numbers",
      "builtins['migrations'].dir must be a folder",
      "builtins['test-layout'].floor must be a whole number",
      'builtins: unknown check "lint" (known: migrations, file-size, test-layout)'
    ])
  })

  test('a config with bad builtins is a config problem', () => {
    expect(
      gatesConfigProblems({ profiles: ['full'], checks: [], builtins: { migrations: {} } as never })
    ).toEqual(["builtins['migrations'].dir must be a folder"])
  })
})

describe('check command', () => {
  test('lists what git sees, names with any characters', () => {
    const root = tree({ 'a.ts': '', 'src/übersicht.ts': '' }, true)
    expect(listedPaths(root)).toEqual(['a.ts', 'src/übersicht.ts'])
  })

  test('runBuiltin refuses a check the config gives no options', () => {
    const out = collect()
    expect(runBuiltin('file-size', {}, '/', out.io)).toBe(2)
    expect(out.lines[0]).toContain("builtins['file-size']")
  })

  test("`check <name>` runs a built-in with the config's options", async () => {
    const config = (builtins: string): string =>
      `export default { profiles: ['full'], checks: [], builtins: ${builtins} }\n`
    const root = tree(
      { 'src/a.ts': 'x\nx\n', 'gates.config.mjs': config("{ 'file-size': { max: 1, floor: 1 } }") },
      true
    )
    const out = collect()
    expect(await main(['check', 'file-size'], { cwd: root, ...out.io })).toBe(1)
    expect(out.lines.join('\n')).toContain('src/a.ts is 2 lines')
    expect(await main(['check', 'nope'], { cwd: root, ...collect().io })).toBe(2)
  })
})
