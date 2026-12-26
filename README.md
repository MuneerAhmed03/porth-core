# porth-core

Durable local storage and SQLite for Vite apps on the web and Android.

> **Status: pre-alpha.** The API may change before `1.0`.

```bash
npm install porth-core
```

## Key-value storage

```ts
import { Storage } from 'porth-core'

await Storage.set('theme', 'dark')
const theme = await Storage.get<string>('theme')
```

`Storage` uses IndexedDB in the browser and SharedPreferences on Android.

## SQLite

```ts
import { DB } from 'porth-core'

await DB.exec(
  'CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, title TEXT NOT NULL)'
)

const { lastInsertRowid } = await DB.insert('INSERT INTO notes (title) VALUES (?)', ['First note'])
const notes = await DB.all<{ id: number; title: string }>('SELECT * FROM notes')
```

- `DB.all(sql, params)` returns rows (also handles CTEs, `PRAGMA`, and `RETURNING`).
- `DB.run(sql, params)` returns `{ changes }` for `UPDATE`/`DELETE`.
- `DB.insert(sql, params)` returns `{ changes, lastInsertRowid }`.
- `DB.exec(sql, params?)` runs DDL and statements without a result.

The browser build uses `sql.js`; Android uses the device SQLite through the Porth shell.

## Drizzle

```ts
import { createPorthDrizzle } from 'porth-core/drizzle'
import migrations from './migrations.generated'
import { schema } from './schema'

export const db = createPorthDrizzle({ schema, migrations })
```

Generate and bundle migrations with:

```bash
npx drizzle-kit generate
npx porth-cli drizzle bundle
```

## Browser SQLite status

Browser `DB` is currently in-memory and loads `sql.js` from a CDN. It is useful for development,
but relational data is not persisted across page reloads yet. `Storage` does persist in the browser.

## Links

- CLI and monorepo: <https://github.com/MuneerAhmed03/porth>
- Android shell: <https://github.com/MuneerAhmed03/porth-shell>

### SQLite consistency

Use `await DB.batch([{ sql, params }, ...])` for all-or-nothing writes or
`await DB.transaction(async tx => { await tx.run(sql, params) })`. Use only
the supplied transaction handle inside the callback. Calls on the global DB
queue behind it. Drizzle batches and transactions use the same queue.
Use one SQL statement per call. Foreign keys are enabled on connection open.
Migrations check existing references and report violations without deleting rows.

Use Uint8Array for BLOBs and bigint for exact 64-bit INTEGER columns. Safe
integers return as numbers. sql.js binds bigint via decimal text, so use
CAST(? AS INTEGER) for untyped expressions. DatabaseError.code distinguishes
INVALID_PARAMETER, CONSTRAINT, SQL_ERROR, CLOSED and PERSISTENCE.

The browser build embeds SQLite WASM. IndexedDB stores one database per
origin, with Web Locks coordinating tabs where available. Each write unit
exports the database, so batch related changes. Clearing site data deletes
it. Environments without IndexedDB use memory only.

Use `await Permissions.request('CAMERA')` from a user action after declaring
CAMERA in .porth/config.json. This requests an Android runtime permission.
It returns false for undeclared permissions and in ordinary browsers.
