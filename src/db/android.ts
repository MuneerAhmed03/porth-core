import { decodeCell, encode, DatabaseError } from './values'
import { callNative } from '../bridge'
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

export type Statement = { sql: string; params?: unknown[]; method?: DrizzleMethod }

function invalidReply(): never {
  throw new DatabaseError('OUTCOME_UNKNOWN', 'Invalid native database response. Check saved state before retrying.')
}

function response(result: string) {
  let parsed
  try { parsed = JSON.parse(result) } catch {
    invalidReply()
  }
  if (hasErrorField(parsed)) throw new DatabaseError(parsed.code ?? 'SQL_ERROR', parsed.error)
  return parsed
}

function decodeRows(value: DrizzleResult) {
  if (!Array.isArray(value?.rows)) invalidReply()
  const { rows } = value
  return { rows: rows.map(row => Array.isArray(row) ? row.map(decodeCell) : decodeCell(row)) }
}

export class AndroidDB {
  constructor(private readonly token: [] | [string] = []) {}

  session() {
    return new AndroidDB([crypto.getRandomValues(new Uint32Array(4)).join('-')])
  }

  abort() {
    if (this.token.length) void callNative('dbAbort', this.token[0]).catch(() => undefined)
  }

  async batch(statements: Statement[]) {
    const encoded = statements.map(({ sql, params, method }) => ({ sql, params: encode(params ?? []), method }))
    const result = await callNative('dbBatch', JSON.stringify(encoded))
    const replies = response(result)
    if (!Array.isArray(replies) || replies.length !== statements.length) invalidReply()
    return replies.map(decodeRows)
  }

  private async query<T>(sql: string, params: unknown[] | undefined, mode: QueryMode): Promise<T> {
    const result = await callNative('dbQuery', sql, encode(params), mode, ...this.token)
    const parsed = response(result)
    if (mode === 'all' ? !Array.isArray(parsed) : typeof parsed?.changes !== 'number') invalidReply()
    if (mode === 'insert' && parsed.lastInsertRowid == null) invalidReply()
    if (Array.isArray(parsed)) {
      for (const row of parsed) for (const key of Object.keys(row)) row[key] = decodeCell(row[key])
    } else if (mode === 'insert') {
      const insert = parsed as InsertResult
      insert.lastInsertRowid = decodeCell(insert.lastInsertRowid) as number | bigint
    }
    return parsed as T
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
    const result = await callNative('dbQueryRaw', sql, params.length ? encode(params) : null, method, ...this.token)
    return decodeRows(response(result))
  }
}
