# Porth

Install the runtime and CLI together in a Vite project. Start Docker, then build a signed APK.

> **Status: pre-alpha.** The API may change before `1.0`.

```bash
npm install porth-core
npx porth build
```

The APK is written to `dist/app.apk`. The CLI runs in Node and stays out of
your browser bundle. The default Android builder is pulled from GHCR.

Starting with 0.1.1, `porth-core` includes the CLI. Existing projects can run
`npm install porth-core@latest` and keep their `porth-core` imports. If you
previously installed the package under a different name, update imports to
`porth-core` and `porth-core/drizzle` and remove the old dependency.

Remove any separate `porth-cli` dependency. If you use Drizzle, run
`npx porth drizzle bundle` to refresh generated files. Keep your SQL history,
Android package ID and signing credentials.

## Coding agent skill

Give your agent [SKILL.md](https://raw.githubusercontent.com/MuneerAhmed03/porth-core/master/skills/porth/SKILL.md) directly and describe the app you want.
It can check your setup before Node.js is installed. Ask it to follow the
document and build your APK.

Alternatively, paste this prompt into your agent from the project folder.

> Turn this project into an Android app using Porth. Check Node.js 22.12+, npm, npx and Docker on my system first. Ask before installing or upgrading system tools or starting Docker. Make only approved changes and recheck. Then run npm install porth-core && npx porth skill install, read the installed skill and build my APK.

Your agent checks the machine and asks before changing system tools.
The skill installer itself only copies files.

Starting with 0.1.2, this package includes the [Porth skill](skills/porth/SKILL.md)
and its reference guides. Run from the project root after installing Core.

```bash
npx porth skill install
```

Ask your agent to read the printed SKILL.md path and build your Android APK.
The installer works offline using the installed package. It checks the project
and home directory for Claude Code (`.claude`, `CLAUDE.md`) and Codex
(`.codex`, `.agents`, `AGENTS.md`). If neither is detected it installs both.

| Command | Result |
| --- | --- |
| `npx porth skill install --agent claude` | Copy to `.claude/skills/porth/` |
| `npx porth skill install --agent codex` | Copy to `.agents/skills/porth/` |
| `npx porth skill install --global` | Use those paths under your home directory. Can combine with `--agent`. |
| `npx porth skill print` | Print SKILL.md without installing files |

Rerun after upgrading Core. Identical files are skipped. If an installed file
differs, back up any edits before adding `--force` to replace bundled files.
Unrelated files are preserved. Remove any separate project dependency on
`porth-cli` to avoid competing executables.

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

Prefer Drizzle for app data. Install `drizzle-orm@0.45` and add `drizzle-kit@0.31` as a dev dependency. Configure the SQLite dialect and output migrations to `drizzle/`.

```ts
import { createPorthDrizzle } from 'porth-core/drizzle'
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

## License

Porth Core and the bundled agent skill are licensed under the [MIT License](LICENSE). Include the copyright and permission notice when redistributing copies or substantial portions of the software.

Third-party components retain their own licenses. The MIT license does not grant trademark rights to the Porth name or logo.
