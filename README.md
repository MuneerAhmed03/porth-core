# Porth

Install the runtime and CLI together in a Vite project. Start Docker, then build a signed APK.

> **Status: pre-alpha.** The API may change before `1.0`.

```bash
npm install porth@npm:porth-core
npx porth build
```

The APK is written to `dist/app.apk`. The CLI runs in Node and stays out of
your browser bundle. The default Android builder is pulled from GHCR.

The npm alias installs `porth-core` under the local name `porth`. It includes
`porth-cli` from version 0.1.1 onward. Use one runtime name per project.

Existing apps can run `npm install porth-core@latest` and keep their original
imports. To adopt the alias instead, use the command above, change imports to
`porth` and `porth/drizzle`, and remove the direct `porth-core` dependency.
Remove any separate CLI dependency and run `npx porth drizzle bundle` if you
use migrations. Keep your package ID, signing keys and migration history.

## Key-value storage

```ts
import { Storage } from 'porth'

await Storage.set('theme', 'dark')
const theme = await Storage.get<string>('theme')
```

`Storage` uses IndexedDB in the browser and SharedPreferences on Android.

## SQLite

```ts
import { DB } from 'porth'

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

Prefer Drizzle for app data. Install `drizzle-orm@0.45` and add `drizzle-kit@0.31` as a dev dependency. Configure the SQLite dialect and output migrations to `drizzle/`.

```ts
import { createPorthDrizzle } from 'porth/drizzle'
import migrations from './migrations.generated'
import { schema } from './schema'

export const db = createPorthDrizzle({ schema, migrations })
```

Generate and bundle migrations with:

```bash
npx drizzle-kit generate
npx porth drizzle bundle
```

## Browser SQLite status

Porth targets Android first. APKs use native SQLite and work offline.
Browser development loads sql.js 1.10.2 and its WASM from cdn.jsdelivr.net
on the first SQL call. Both downloads use integrity checks. Allow the CDN
in script-src and connect-src if your app uses CSP. A failed load reports
SQLITE_UNAVAILABLE and can be retried. The browser fallback uses IndexedDB
where available and shares one runtime between raw SQL and Drizzle.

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

IndexedDB stores one database per
origin, with Web Locks coordinating tabs where available. Each write unit
exports the database, so batch related changes. Clearing site data deletes
it. Environments without IndexedDB use memory only.

Use `await Permissions.request('CAMERA')` from a user action after declaring
CAMERA in .porth/config.json. This requests an Android runtime permission.
It returns false for undeclared permissions and in ordinary browsers.

On Android, use `DB.batch` or Drizzle's `db.batch` for a complete save. Once the shell accepts it, navigation does not cancel it. Interactive transactions depend on the current document and roll back on document replacement. In-page navigation keeps them alive. A lost native reply raises `OUTCOME_UNKNOWN`. Check the saved state before retrying a write. Porth never replays it automatically.
