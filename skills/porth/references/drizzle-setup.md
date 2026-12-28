# Drizzle setup (`porth-core/drizzle`)

Use Drizzle by default for every new relational store, including small apps.

## Install

Follow the [consumer setup](../SKILL.md#1-prepare-the-consumer) for package versions and Drizzle configuration.

## Recommended file layout

```text
src/data/
  db/schema.ts
  db/client.ts
  db/migrations.generated.ts
  repositories/noteRepository.ts
  storage/preferences.ts
drizzle.config.ts
```

## Schema and DB client

```ts
// src/data/db/schema.ts
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const notes = sqliteTable('notes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  body: text('body').notNull(),
  createdAt: integer('created_at').notNull()
})

export const schema = { notes }
```

```ts
// src/data/db/client.ts
import { createPorthDrizzle } from 'porth-core/drizzle'
import migrations from './migrations.generated'
import { schema } from './schema'

export const db = createPorthDrizzle({ schema, migrations })
```

## Migrations and bootstrap

Generate Drizzle migrations first, then bundle them for Porth's browser/Android runtime:

```bash
./node_modules/.bin/drizzle-kit generate
./node_modules/.bin/porth drizzle bundle
./node_modules/.bin/porth drizzle bundle --check
```

The bundler writes `src/data/db/migrations.generated.ts` by default. It uses `.porth/drizzle-bundle-state.json` to skip parsing and writing when Drizzle inputs have not changed.

`porth-core/drizzle` accepts migration objects shaped like:
- `sql: string[]`
- `folderMillis: number`
- `hash: string`
- `bps: boolean`
- `idx?: number`
- `tag?: string`

`createPorthDrizzle({ schema, migrations })` runs migrations lazily before the first query, so repositories can use the exported `db` like a normal Drizzle client.

`RETURNING` queries are passed through to SQLite. Browser `sql.js` supports them when its SQLite engine does; Android support depends on the SQLite version available on the device.

## Repository pattern (Drizzle path)

```ts
// src/data/repositories/noteRepository.ts
import { desc } from 'drizzle-orm'
import { db } from '../db/client'
import { notes } from '../db/schema'

export async function listNotes() {
  return db.select().from(notes).orderBy(desc(notes.createdAt))
}

export async function createNote(input: { title: string; body: string }) {
  await db.insert(notes).values({
    title: input.title,
    body: input.body,
    createdAt: Date.now()
  })
}
```

## Key-value wrappers still use `Storage`

Use `Storage` for app preferences and lightweight keys, even when relational data uses Drizzle.

## Drizzle-mode review checklist

1. `db` is created with `createPorthDrizzle({ schema, migrations })`.
2. Migrations are committed and versioned with the app.
3. Repositories hide Drizzle specifics from UI components.
4. `Storage` wrappers are typed and namespaced.
5. No duplicated schema constants across files.
