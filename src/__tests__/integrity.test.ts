import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { sql } from 'drizzle-orm'
import { createRequire } from 'node:module'
import initSqlJs from 'sql.js'
import { DB } from '../db'
import { createPorthDrizzle, initDB } from '../drizzle'

const require = createRequire(import.meta.url)
globalThis.__porthSqlJsInit = () => initSqlJs({
  locateFile: () => require.resolve('sql.js/dist/sql-wasm.wasm'),
  useOldExtensionFunctions: true
})

it('rolls back failed batches and preserves bytes and signed int64 across reloads', async () => {
  await DB.exec('CREATE TABLE items(id INTEGER PRIMARY KEY, data BLOB)')
  const id = 9223372036854775807n
  const bytes = new Uint8Array([0, 255, 17])
  expect(await DB.insert('INSERT INTO items VALUES (?,?)', [id, bytes])).toMatchObject({lastInsertRowid: id})
  await expect(DB.batch([{sql:'DELETE FROM items'}, {sql:'INSERT INTO missing VALUES (1)'}])).rejects.toMatchObject({code:'SQL_ERROR'})
  vi.resetModules()
  const { DB: reopened } = await import('../db')
  expect(await reopened.all('SELECT * FROM items')).toEqual([{id, data:bytes}])
  await expect(DB.insert('INSERT INTO items VALUES (?,?)', [Number(id), bytes])).rejects.toMatchObject({code:'INVALID_PARAMETER'})
})

it('serializes migrations, Drizzle transactions and competing raw writes', async () => {
  const config = { migrations: [{hash:'v1', folderMillis:1, bps:false, sql:[
    'CREATE TABLE parent(id INTEGER PRIMARY KEY)',
    'CREATE TABLE child(id INTEGER REFERENCES parent(id))'
  ]}] }
  await Promise.all([initDB(config), initDB(config)])
  const db = createPorthDrizzle(config)
  await expect(db.batch([db.run(sql`insert into parent values(1)`), db.run(sql`insert into child values(2)`)])).rejects.toThrow()
  expect(await DB.all('SELECT * FROM parent')).toEqual([])
  let outside!: Promise<void>
  await expect(db.transaction(async tx => {
    await tx.run(sql`insert into parent values(1)`)
    outside = DB.exec('insert into parent values(2)')
    throw new Error('cancel')
  })).rejects.toThrow('cancel')
  await outside
  expect(await DB.all('SELECT * FROM parent')).toEqual([{id:2}])
})

it('rolls the migration ledger and schema back together and permits a retry', async () => {
  const first = { hash: 'setup', folderMillis: 1, bps: false, sql: ['CREATE TABLE retry(id INTEGER)'] }
  const second = { hash: 'failure', folderMillis: 2, bps: false, sql: ['INVALID SQL'] }
  await expect(initDB({ migrations: [first, second] })).rejects.toThrow(/failure/)
  expect(await DB.all("SELECT name FROM sqlite_master WHERE name = 'retry'")).toEqual([])
  await initDB({ migrations: [first] })
  expect(await DB.all('SELECT * FROM retry')).toEqual([])
})

it('exec preserves multi-statement browser scripts', async () => {
  await DB.exec('CREATE TABLE script(id INTEGER); INSERT INTO script VALUES (42)')
  expect(await DB.all('SELECT * FROM script')).toEqual([{id:42}])
})

it('allows retrying the same Drizzle instance after a failed migration', async () => {
  const db = createPorthDrizzle({ migrations: [
    { hash: 'late', folderMillis: 3, bps: false, sql: ['INSERT INTO late_table VALUES(1)'] }
  ] })
  await expect(db.values(sql`select 1`)).rejects.toThrow()
  await DB.exec('CREATE TABLE late_table(id INTEGER)')
  expect(await db.values(sql`select id from late_table`)).toEqual([[1]])
})
