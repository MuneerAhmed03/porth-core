import { DB } from '../db/index'
import type { DrizzleMethod, DrizzleResult } from '../db/types'
import { drizzle as drizzleSqliteProxy } from 'drizzle-orm/sqlite-proxy'
import type { SqliteRemoteDatabase } from 'drizzle-orm/sqlite-proxy'
import { initDB } from './migrator'
import type { MigrationConfig } from './types'

type DrizzleQuery = (sql: string, params: unknown[], method: DrizzleMethod) => Promise<DrizzleResult>
type DrizzleBatchQuery = (queries: { sql: string; params: unknown[]; method: DrizzleMethod }[]) => Promise<DrizzleResult[]>

function createAdapter<TSchema extends Record<string, unknown>>(schema?: TSchema, config?: MigrationConfig) {
  let ready: Promise<void> | undefined
  function ensureReady() {
    if (!config) return
    ready ??= initDB(config).catch(error => {
      ready = undefined
      throw error
    })
    return ready
  }

  const query: DrizzleQuery = async (...args) => {
    await ensureReady()
    return DB.__drizzleQuery(...args)
  }
  const batch: DrizzleBatchQuery = async queries => {
    await ensureReady()
    return DB.transaction(async tx => {
      const results: DrizzleResult[] = []
      for (const { sql, params, method } of queries) {
        results.push(await tx.__drizzleQuery(sql, params, method))
      }
      return results
    })
  }
  const db = drizzleSqliteProxy(query, batch, { schema })
  db.transaction = async (callback, options) => {
    await ensureReady()
    return DB.__exclusive(tx => drizzleSqliteProxy(tx.__drizzleQuery, { schema }).transaction(callback, options))
  }
  return db
}

export function createDB(): SqliteRemoteDatabase
export function createDB<TSchema extends Record<string, unknown>>(
  schema: TSchema
): SqliteRemoteDatabase<TSchema>
export function createDB<TSchema extends Record<string, unknown>>(
  schema?: TSchema
): SqliteRemoteDatabase | SqliteRemoteDatabase<TSchema> {
  return createAdapter(schema)
}

export function createPorthDrizzle(config: MigrationConfig): SqliteRemoteDatabase
export function createPorthDrizzle<TSchema extends Record<string, unknown>>(
  config: MigrationConfig & { schema: TSchema }
): SqliteRemoteDatabase<TSchema>
export function createPorthDrizzle<TSchema extends Record<string, unknown>>(
  config: MigrationConfig & { schema?: TSchema }
): SqliteRemoteDatabase | SqliteRemoteDatabase<TSchema> {
  return createAdapter(config.schema, config)
}
