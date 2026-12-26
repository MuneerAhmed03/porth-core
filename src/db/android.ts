import { decodeCell, encode, DatabaseError } from './values'
import { getBridge } from '../bridge'
import type { DrizzleMethod, DrizzleResult, InsertResult, QueryMode, RunResult } from './types'

type ErrorResponse = { error: string; code?: string }

function hasErrorField(value: unknown): value is ErrorResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof (value as { error: unknown }).error === 'string'
  )
}

export class AndroidDB {
  private query<T>(sql: string, params: unknown[] | undefined, mode: QueryMode): Promise<T> {
    return Promise.resolve().then(() => {
      const result = getBridge().dbQuery(sql, encode(params), mode)
      const parsed = JSON.parse(result) as unknown
      if (hasErrorField(parsed)) {
        throw new DatabaseError(parsed.code ?? 'SQL_ERROR', parsed.error)
      }
      if (Array.isArray(parsed)) {
        for (const row of parsed) for (const key of Object.keys(row)) row[key] = decodeCell(row[key])
      } else if (mode === 'insert') {
        const insert = parsed as InsertResult
        insert.lastInsertRowid = decodeCell(insert.lastInsertRowid) as number | bigint
      }
      return parsed as T
    })
  }

  all<T = unknown>(sql: string, params?: unknown[]): Promise<T[]> {
    return this.query<T[]>(sql, params, 'all')
  }

  run(sql: string, params?: unknown[]): Promise<RunResult> {
    return this.query<{ changes: number }>(sql, params, 'run').then(({ changes }) => ({ changes }))
  }

  insert(sql: string, params?: unknown[]): Promise<InsertResult> {
    return this.query<InsertResult>(sql, params, 'insert')
  }

  exec(sql: string, params?: unknown[]): Promise<void> {
    return this.query<{ changes: number; lastInsertRowid: number }>(sql, params, 'exec').then(
      () => undefined
    )
  }

  async drizzleQuery(sql: string, params: unknown[] = [], method: DrizzleMethod): Promise<DrizzleResult> {
    return Promise.resolve().then(() => {
      const result = getBridge().dbQueryRaw(sql, params.length ? encode(params) : null, method)
      const parsed = JSON.parse(result) as unknown
      if (hasErrorField(parsed)) {
        throw new DatabaseError(parsed.code ?? 'SQL_ERROR', parsed.error)
      }
      const { rows } = parsed as DrizzleResult
      return { rows: rows.map(row => Array.isArray(row) ? row.map(decodeCell) : decodeCell(row)) }
    })
  }
}
