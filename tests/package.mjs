// Run after npm run build. Self-references exercise the public exports map.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { test } from 'node:test'

const require = createRequire(import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))

test('the package exposes storage and the optional adapter in both module formats', async () => {
  for (const load of [require, id => import(id)]) {
    const { DB, Storage } = await load('porth-core')
    assert.equal(typeof DB.all, 'function')
    assert.equal(typeof Storage.get, 'function')
    assert.equal(typeof (await load('porth-core/drizzle')).createPorthDrizzle, 'function')
  }
})

test('the local command runs the pinned CLI', () => {
  const version = execFileSync(process.execPath, [manifest.bin.porth, '--version'], {
    cwd: new URL('../', import.meta.url), encoding: 'utf8'
  })
  assert.equal(version.trim(), manifest.dependencies['porth-cli'])
})

function sandbox(t) {
  const root = mkdtempSync(join(tmpdir(), 'porth-skill-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const home = join(root, 'home')
  const cwd = join(root, 'app')
  mkdirSync(home)
  mkdirSync(cwd)
  const run = (...args) => execFileSync(process.execPath, [fileURLToPath(new URL('../bin/porth.js', import.meta.url)), 'skill', ...args], {
    cwd, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, HOME: home, USERPROFILE: home }
  })
  return { home, cwd, run }
}

test('print is exact and install copies both complete skills on a fresh project', t => {
  const { cwd, run } = sandbox(t)
  const skill = run('print')
  assert.equal(skill, readFileSync(new URL('../skills/porth/SKILL.md', import.meta.url), 'utf8'))
  assert.deepEqual(readdirSync(cwd), [])
  run('install')
  const output = run('install')
  for (const dir of ['.claude', '.agents']) {
    const path = join(cwd, dir, 'skills/porth')
    assert.ok(output.includes(join(path, 'SKILL.md')))
    assert.equal(readFileSync(join(path, 'SKILL.md'), 'utf8'), skill)
    assert.deepEqual(readFileSync(join(path, 'LICENSE')), readFileSync(new URL('../LICENSE', import.meta.url)))
    assert.equal(readdirSync(join(path, 'references')).length, 3)
  }
})

test('detect Claude, target global Codex and preserve edits', t => {
  const { cwd, home, run } = sandbox(t)
  mkdirSync(join(home, '.claude'))
  run('install')
  assert.deepEqual(readdirSync(cwd), ['.claude'])
  run('install', '--global', '--agent', 'codex')
  const file = join(home, '.agents/skills/porth/SKILL.md')
  writeFileSync(file, 'edited')
  assert.throws(() => run('install', '--global'), /--force/)
  assert.equal(readFileSync(file, 'utf8'), 'edited')
  run('install', '--agent', 'codex', '--global', '--force')
  assert.equal(readFileSync(file, 'utf8'), run('print'))
})

test('reject invalid arguments and linked destinations', t => {
  const { cwd, home, run } = sandbox(t)
  assert.throws(() => run('install', '--agent', 'unknown'))
  assert.throws(() => run('print', '--global'))
  symlinkSync(home, join(cwd, '.claude'), 'junction')
  assert.throws(() => run('install', '--agent', 'claude', '--force'), /Refusing/)
  assert.deepEqual(readdirSync(home), [])
})
