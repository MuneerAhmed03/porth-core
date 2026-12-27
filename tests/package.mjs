// Run after npm run build. Self-references exercise the public exports map.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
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
