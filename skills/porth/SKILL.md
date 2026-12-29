---
name: porth
description: Turn a new or existing Vite app into a signed Android APK with Porth. Use for Porth builds, local SQLite data, Drizzle migrations, offline workflows and device verification. Prefer Drizzle even for small apps.
---

# Vite to Android with Porth

Aim for a working installed APK. Keep Vite's default root and `dist` output.
Use the existing UI framework or start with vanilla TypeScript. Prefer Drizzle
for all relational data, including single-table apps. Keep working schemas and
migration history. Use raw SQL only when explicitly requested or necessary for
an existing integration. Don't pause for a database or folder preference.

## 0. Check the build environment

If the user pasted or attached this document, follow it directly. No prior
Porth installation, Node.js or companion files are needed to begin. Do not
run an npm command to load this skill or install a second copy.

Before setting up an APK build, check the machine where the build will run.
Reuse recent results and approvals from the setup prompt. Skip this step for
storage-only tasks. If you cannot run commands, give the user the checks and
ask for results. Never assume a sandbox reflects the user's laptop.

1. Identify the OS, CPU, shell and existing package or version managers.
   Check `node --version` (22.12+ for this workflow), `npm --version` and
   `npx --version`. Respect project version pins. Prefer an installed compatible
   Node version for this shell over changing system defaults.
2. Run `docker --version` and, if available, `docker info --format '{{.ServerVersion}}'`.
   Check PATH and installed apps before calling a tool missing. If only the
   server check fails, check the selected Docker context and distinguish a
   stopped service from access, network or configuration errors. Do not
   reinstall Docker for a connection error or silently switch contexts.
3. If ready, continue immediately. Otherwise explain what is missing, why it
   matters and the proposed changes in one short request. Ask for explicit
   approval and wait before installing or upgrading system tools, starting a
   service or changing system settings. Offer to start an existing Docker
   runtime if stopped. Never treat a build request as permission for these
   changes. If declined, skip those changes, offer manual steps and continue
   only work that does not need them.
4. After approval, perform only the agreed steps. Use the user's existing
   package manager or official installers for their OS and CPU. Prefer
   [Node.js](https://nodejs.org/) with npm and [Docker Desktop](https://docs.docker.com/desktop/)
   on macOS or Windows, or [Docker Engine](https://docs.docker.com/engine/install/)
   on Linux. Let the user handle admin prompts, license acceptance and restarts.
   Do not request passwords in chat. If blocked, give the next manual step.
5. Refresh the shell if needed, allow Docker time to start, then repeat the
   checks. Resume the original build once ready without asking again. If a
   check still fails, report it and pause the dependent steps. No host Android
   SDK, JDK, Gradle, emulator or adb is required to produce an APK.

## 1. Prepare the consumer

Work from the app root. The container supplies the Android SDK and JDK.
For a fresh project, create a private ESM package.json with a lowercase name,
version `1.0.0`, scripts `dev: vite` and `build: tsc --noEmit && vite build`.
Keep the build script free of Porth commands because Porth calls it.
Use root index.html with a viewport meta tag and a module entry /src/main.ts.
Use tsconfig.json with include ["src"], strict, target ES2022, module ESNext,
moduleResolution Bundler, skipLibCheck, types ["vite/client"] and DOM libs.

### Standard setup

Install `porth-core` in the app directory.
It includes the project-local CLI, storage, SQLite and
the optional Drizzle adapter. Add the Drizzle packages for relational data.
Respect existing compatible versions and the project's lockfile.

```sh
npm install porth-core drizzle-orm@0.45.2
npm install -D drizzle-kit@0.31
# For a new project without Vite and TypeScript
npm install -D vite@6 typescript@5
npx porth --version
```

For existing projects, use `porth-core` 0.1.1 or later. Import the runtime
from `porth-core` and the adapter from `porth-core/drizzle`. Remove redundant
runtime and CLI dependencies. For Drizzle, run `npx porth drizzle bundle`
to refresh generated files. Preserve SQL history, signing credentials,
package ID and versions.

If this document arrived alone, use the instructions here. After installing
Core, optional guides are in `node_modules/porth-core/skills/porth/references/`.
For more detail, see [Drizzle setup](references/drizzle-setup.md),
[raw SQL setup](references/raw-setup.md) or [design principles](references/design-principles.md).
Keep credentials, .porth/keystore/ and generated build outputs out of Git.

## 2. Define the database

Use root drizzle.config.ts and a single schema module. Adapt the example
fields to the product. Store calendar dates as local YYYY-MM-DD strings
and timestamps as integer milliseconds. Use stable keys and constraints.

```ts
// drizzle.config.ts
import { defineConfig } from 'drizzle-kit'
export default defineConfig({
  dialect: 'sqlite', schema: './src/data/db/schema.ts', out: './drizzle'
})
```

```ts
// src/data/db/schema.ts
import { sqliteTable, integer, text } from 'drizzle-orm/sqlite-core'
export const items = sqliteTable('items', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  label: text('label').notNull(),
  done: integer('done', { mode: 'boolean' }).notNull().default(false)
})
```

Generate actual SQL, then convert it to the runtime module. Run these before
type checking, Vite dev or APK packaging and repeat after schema changes.

```sh
./node_modules/.bin/drizzle-kit generate
test -s drizzle/meta/_journal.json
./node_modules/.bin/porth drizzle bundle
test -s src/data/db/migrations.generated.ts
./node_modules/.bin/porth drizzle bundle --check
```

Keep the SQL, snapshots, journal and generated module. Never fabricate the
journal, edit applied migrations, run drizzle-kit push or import Node-only
migrators in the app. Porth bundles existing migrations during builds but
doesn't generate SQL. A skipped bundle on a new Drizzle app is a failure.

```ts
// src/data/db/client.ts
import { createPorthDrizzle } from 'porth-core/drizzle'
import migrations from './migrations.generated'
import * as schema from './schema'
export const db = createPorthDrizzle({ schema, migrations })
```

```ts
// src/data/repositories/items.ts
import { eq } from 'drizzle-orm'
import { db } from '../db/client'
import { items } from '../db/schema'
export const list = () => db.select().from(items).orderBy(items.id)
export const add = (label: string) => db.insert(items).values({ label })
export const finish = (id: number) =>
  db.update(items).set({ done: true }).where(eq(items.id, id))
```

Import one shared client. The first awaited query runs migrations. Await
repository writes, then query fresh rows instead of relying on RETURNING or
a driver's insert ID. Use db.batch for related writes known up front.
Use a transaction callback with its tx handle for dependent steps. An
accepted native batch can finish when the page closes. An unfinished
interactive transaction can roll back. On an unknown write outcome, reload
state before any retry. For optional preferences import `{ Storage }` from `porth-core`. Use
`await Storage.set(key, value)` and `await Storage.get<T>(key)` with namespaced
keys. Missing keys return null.

Render a loading state, then real persisted data or a useful empty state.
Disable duplicate submits, validate input, render user text safely and show
actionable errors. Keep SQL and Drizzle imports out of views. Use touch-sized
controls and test narrow screens. No Node SQLite driver or WASM asset setup.
Browser SQLite fetches sql.js from jsDelivr on first use. Android uses
native SQLite offline. Browser and Android databases are separate.

## 3. Package and verify

The first build can create .porth/config.json automatically. To pick a stable
identity on a new app, create it before building, e.g.
`{"packageName":"com.example.inventory","appName":"Inventory"}`.
Preserve existing IDs, keys and version counters on upgrades. Icons, splash,
orientation, permissions and links are optional. Keep signing material private
and back up the keystore and password separately. Never print their contents.

For a standard release, run `npx porth build` and verify `dist/app.apk`.
Docker pulls the default public builder. Under emulation the first build
can take 15 minutes or longer. Wait for the final signing result.

Use `dev-build` only for live reload with a running dev server. A production APK
must launch without Vite. Gradle can take minutes under emulation. Wait for
signing verification and successful exit. A later Vite build can erase the APK.

On macOS, check `$HOME/Library/Android/sdk/platform-tools/adb` if adb is
missing from PATH. When installation is authorized and a test device exists, run
`adb install -r dist/app.apk`. Launch the app, create a record, force-stop
and reopen, update the record, reopen again and confirm both changes persisted.
Wait for the saved state to appear before closing. A tap alone does not prove
that a write has completed. Test the main screen on a narrow viewport and
check for clipped controls and accidental horizontal scroll.
Never uninstall to work around a signature mismatch without permission.
The config versionCode advances after a successful production build. Report
the installed version from the build output. When testing on Android, check
that search inputs have only one clear button. Use screenshots if UI Automator
cannot see the WebView controls. Report the exact APK path, build command, package ID, migration count and
checks actually run. Separate browser checks from installed-device results.
