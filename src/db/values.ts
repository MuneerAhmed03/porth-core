export class DatabaseError extends Error {
  readonly name = 'DatabaseError'
  constructor(readonly code: string, message: string) {
    super(message)
  }
}

export function databaseError(error: unknown): DatabaseError {
  if (error instanceof DatabaseError) return error
  const message = error instanceof Error ? error.message : String(error)
  return new DatabaseError(/constraint/i.test(message) ? 'CONSTRAINT' : 'SQL_ERROR', message)
}

export function parameter(value: unknown) {
  if (value === null || typeof value === 'string' || value instanceof Uint8Array) return value
  if (typeof value === 'boolean') return Number(value)
  if (typeof value === 'number' && Number.isFinite(value) &&
      (!Number.isInteger(value) || Number.isSafeInteger(value))) return value
  if (typeof value === 'bigint' && BigInt.asIntN(64, value) === value) return value
  throw new DatabaseError('INVALID_PARAMETER', 'Expected a SQLite value. Use bigint for unsafe integers.')
}

export function encode(params?: unknown[]) {
  if (!params) return null
  return JSON.stringify(params.map(input => {
    const value = parameter(input)
    if (typeof value === 'bigint') return { integer: String(value) }
    if (value instanceof Uint8Array) {
      let binary = ''
      for (const byte of value) binary += String.fromCharCode(byte)
      return { blob: btoa(binary) }
    }
    return value
  }))
}

export function decodeCell(value: unknown) {
  if (typeof value !== 'object' || value === null) return value
  if ('blob' in value) return Uint8Array.from(atob(String(value.blob)), c => c.charCodeAt(0))
  if ('integer' in value) return BigInt(String(value.integer))
  return value
}

export function narrow(value: unknown) {
  return typeof value === 'bigint' && Number.isSafeInteger(Number(value)) ? Number(value) : value
}
