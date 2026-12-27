import { DB } from '../db/index'
import type { MigrationConfig } from './types'

const DEFAULT_MIGRATIONS_TABLE = '__porth_migrations'
const VALID_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/

function getMigrationsTable(config: MigrationConfig): string {
  const table = config.migrationsTable ?? DEFAULT_MIGRATIONS_TABLE
  if (!VALID_IDENTIFIER.test(table)) {
    throw new Error(`porth migration table name is invalid: ${table}`)
  }
  return table
}

export async function initDB(config: MigrationConfig): Promise<void> {
  const migrationsTable = getMigrationsTable(config)

  return DB.transaction(tx => migrate(tx, migrationsTable, config))
}

async function migrate(
  tx: Pick<typeof DB, 'all' | 'exec'>,
  migrationsTable: string,
  config: MigrationConfig
) {
  await tx.exec(
    `CREATE TABLE IF NOT EXISTS ${migrationsTable} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hash TEXT NOT NULL UNIQUE,
      applied_at INTEGER NOT NULL
    )`
  )

  const existingRows = await tx.all<{ hash: string }>(`SELECT hash FROM ${migrationsTable}`)
  const appliedHashes = new Set(existingRows.map((row) => row.hash))
  const orderedMigrations = [...config.migrations].sort((a, b) => a.folderMillis - b.folderMillis)

  for (const migration of orderedMigrations) {
    if (appliedHashes.has(migration.hash)) {
      continue
    }

    try {
      for (const sql of migration.sql) {
        await tx.exec(sql)
      }

      await tx.exec(`INSERT INTO ${migrationsTable} (hash, applied_at) VALUES (?, ?)`, [
        migration.hash,
        Date.now()
      ])
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const label = migration.tag ? `${migration.tag} (${migration.hash})` : migration.hash
      throw new Error(`porth migration failed at ${label}: ${message}`)
    }
    appliedHashes.add(migration.hash)
  }
  const violations = await tx.all('PRAGMA foreign_key_check')
  if (violations.length) throw new Error('Existing data violates foreign key constraints')
}
