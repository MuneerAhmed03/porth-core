/// <reference types="vite/client" />
import initSqlJs from 'sql.js'
import wasm from 'sql.js/dist/sql-wasm.wasm?url'
import type { DrizzleMethod, DrizzleResult, InsertResult, RunResult } from './types'
import { narrow, parameter } from './values'
import { snapshot } from './snapshot'

declare global {
  var __porthSqlJsInit: (() => ReturnType<typeof initSqlJs>) | undefined
}

let runtime: ReturnType<typeof initSqlJs> | undefined

export class BrowserDB {
  private db!: initSqlJs.Database

  // The caller owns the origin lock until the snapshot commits. Export closes
  // sql.js's connection, so restore connection settings on every open.
  async exclusive<T>(work: () => Promise<T>): Promise<T> {
    runtime ??= (globalThis.__porthSqlJsInit ?? initSqlJs)({ locateFile: () => wasm, useOldExtensionFunctions: true })
    const SQL = await runtime
    const persistent = typeof indexedDB !== 'undefined'
    if (persistent || !this.db) {
      this.db = new SQL.Database(persistent ? await snapshot() : undefined)
      this.db.run('PRAGMA foreign_keys = ON')
    }
    try {
      const revision = () => JSON.stringify(this.db.exec(
        'SELECT total_changes(); PRAGMA schema_version; PRAGMA user_version; PRAGMA application_id'
      ))
      const before = persistent && revision()
      const result = await work()
      if (persistent && revision() !== before) await snapshot(this.db.export())
      return result
    } finally {
      if (persistent) this.db.close()
    }
  }

  private statement<T>(sql: string, params: unknown[], work: (stmt: initSqlJs.Statement) => T): T {
    const stmt = this.db.prepare(sql)
    try {
      // sql.js binds bigint via decimal text, preserving INTEGER column precision.
      stmt.bind(params.map(parameter) as initSqlJs.BindParams)
      return work(stmt)
    } finally {
      stmt.free()
    }
  }

  private rows(sql: string, params: unknown[]) {
    return this.statement(sql, params, stmt => {
      const columns = stmt.getColumnNames()
      const rows: unknown[][] = []
      const reader = stmt as initSqlJs.Statement & { get(params: undefined, options: { useBigInt: true }): unknown[] }
      while (stmt.step()) rows.push(reader.get(undefined, { useBigInt: true }).map(narrow))
      return { columns, rows }
    })
  }

  async all<T = unknown>(sql: string, params: unknown[] = []): Promise<T[]> {
    const { rows, columns } = this.rows(sql, params)
    return rows.map(row => Object.fromEntries(columns.map((key, i) => [key, row[i]])) as T)
  }

  async run(sql: string, params: unknown[] = []): Promise<RunResult> {
    this.statement(sql, params, stmt => stmt.step())
    return { changes: this.db.getRowsModified() }
  }

  async insert(sql: string, params: unknown[] = []): Promise<InsertResult> {
    const { changes } = await this.run(sql, params)
    const lastInsertRowid = changes ? this.rows('SELECT last_insert_rowid()', []).rows[0][0] : 0
    return { changes, lastInsertRowid: lastInsertRowid as number | bigint }
  }

  async exec(sql: string, params: unknown[] = []): Promise<void> {
    this.statement(sql, params, stmt => stmt.step())
  }

  async drizzleQuery(sql: string, params: unknown[], method: DrizzleMethod): Promise<DrizzleResult> {
    const { rows } = this.rows(sql, params)
    return { rows: method === 'get' ? rows[0] ?? [] : method === 'run' ? [] : rows }
  }
}
