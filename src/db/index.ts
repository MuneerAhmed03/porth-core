import { isAndroid } from '../bridge'
import { AndroidDB, type Statement } from './android'
import { BrowserDB } from './browser'
import { databaseError, DatabaseError } from './values'
import type { DrizzleMethod, DrizzleResult, RunResult, InsertResult } from './types'

type Driver = BrowserDB | AndroidDB
type Work<T> = (driver: Driver) => Promise<T>

// The raw and Drizzle entry points can be loaded as independent bundles.
declare global {
  var __porthQueue: Promise<void> | undefined
}

const driver = isAndroid() ? new AndroidDB() : new BrowserDB()

function exclusive<T>(work: Work<T>): Promise<T> {
  const run = async () => {
    try {
      if (driver instanceof AndroidDB) return await work(driver)
      const execute = () => driver.exclusive(() => work(driver))
      return await (globalThis.navigator?.locks
        ? navigator.locks.request('porth.db', execute)
        : execute())
    } catch (error) {
      throw databaseError(error)
    }
  }
  const result = (globalThis.__porthQueue ?? Promise.resolve()).then(run)
  globalThis.__porthQueue = result.then(() => undefined, () => undefined)
  return result
}

function queries(schedule: <T>(work: Work<T>) => Promise<T>): Session {
  return {
    all: <T = unknown>(sql: string, params?: unknown[]) => schedule(db => db.all<T>(sql, params)),
    run: (sql: string, params?: unknown[]) => schedule(db => db.run(sql, params)),
    insert: (sql: string, params?: unknown[]) => schedule(db => db.insert(sql, params)),
    exec: (sql: string, params?: unknown[]) => schedule(db => db.exec(sql, params)),
    __drizzleQuery: (sql: string, params: unknown[], method: DrizzleMethod) =>
      schedule(db => db.drizzleQuery(sql, params, method))
  }
}

// Keep implementation-only sql.js types out of the public declarations.
interface Session {
  all<T = unknown>(sql: string, params?: unknown[]): Promise<T[]>
  run(sql: string, params?: unknown[]): Promise<RunResult>
  insert(sql: string, params?: unknown[]): Promise<InsertResult>
  exec(sql: string, params?: unknown[]): Promise<void>
  __drizzleQuery(sql: string, params: unknown[], method: DrizzleMethod): Promise<DrizzleResult>
}

function scoped<T>(work: (tx: Session) => Promise<T>) {
  return exclusive(async db => {
    const session = db instanceof AndroidDB && window.PorthNative ? db.session() : db
    let active = true
    const tx = queries(async query => {
      if (!active) throw new DatabaseError('CLOSED', 'Transaction has ended')
      try { return await query(session) } catch (error) { throw databaseError(error) }
    })
    try {
      return await work(tx)
    } catch (error) {
      // A lost BEGIN reply can leave the native connection in a transaction.
      if (session instanceof AndroidDB) session.abort()
      throw error
    } finally {
      active = false
    }
  })
}

function transaction<T>(work: (tx: Session) => Promise<T>) {
  return scoped(async tx => {
    await tx.exec('BEGIN IMMEDIATE')
    try {
      const result = await work(tx)
      await tx.exec('COMMIT')
      return result
    } catch (error) {
      await tx.exec('ROLLBACK').catch(() => undefined)
      throw error
    }
  })
}

function batch(statements: Statement[]): Promise<DrizzleResult[]> {
  if (driver instanceof AndroidDB && window.PorthNative) return exclusive(() => driver.batch(statements))
  return transaction(async tx => {
    const results: DrizzleResult[] = []
    for (const { sql, params, method } of statements) {
      if (method) results.push(await tx.__drizzleQuery(sql, params ?? [], method))
      else await tx.exec(sql, params)
    }
    return results
  })
}

export const DB = {
  ...queries(exclusive),
  transaction,
  batch: (statements: { sql: string; params?: unknown[] }[]) => batch(statements).then(() => undefined),
  __drizzleBatch: batch,
  /** @internal Drizzle manages transaction boundaries within this scope. */
  __exclusive: scoped
}
