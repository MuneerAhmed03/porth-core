# Blind Vite-to-APK trial

This file is for the evaluator. Append the local setup supplement below to a trial copy of SKILL.md. Give the author that copy and a product
brief. Keep the project empty of examples and dependencies. The CLI package
contains the shell template, so install it only in the execution workspace.

## Preparation

1. Build matching Core and CLI distributions with the intended Shell revision.
   Run `yalc publish --no-scripts` from each package directory in a dedicated
   yalc store. Verify both staged signatures against the consumer's yalc.lock.
   A version string alone cannot distinguish two local builds.
2. Confirm the Docker daemon and local image are ready. Use a fresh app folder
   under a Docker-shared path. Record tool versions and whether caches are warm.
3. Use a fresh session with terminal, Docker, emulator, third-party npm
   packages and third-party docs. Keep Porth source checkouts and earlier
   trials outside the workspace. If this is only a project boundary, disclose
   that and audit tool use. Let the author debug without evaluator help.

## Author prompt

> Using only the supplied SKILL.md for Porth guidance, create a Vite app
> to track items lent to friends. Support borrower, due date, overdue and
> upcoming groups, return, history and undo. Use the staged local yalc
> packages. Build, install and test the APK yourself. Verify saved data
> after a force-stop and relaunch. Record the first build result, any
> retries, and what you verified. Do not inspect Porth source or past trials.

For repeat trials change the product and use a new context.

## Scoring

Record the first build command and exit code separately from eventual
success after independent retries. Any evaluator fix, package refresh
or coaching starts an assisted follow-up. Distinguish infrastructure
failures from errors in the skill or generated implementation.

- Verify local package provenance, generation of real SQLite migration SQL,
  bundle freshness, strict type checking and a production Vite build.
- Verify APK signature, package ID and installation. Stop Vite, launch the app,
  exercise a write, wait for confirmation, force-stop, reopen, then repeat with
  an update. Check a second launch for duplicate migration effects.
- Check the corresponding UI flows in a fresh mobile browser context. Record
  browser-only failures separately. Never count a browser pass as Android.
- Count a one-shot pass only when the unchanged submission meets all required
  gates. Report cold or warm cache state, elapsed time, fixes and remaining
  gaps. A corrected replay does not count as a fresh blind trial.

## Local setup supplement for the author

### Local benchmark only

When explicitly testing unpublished builds, replace the install steps above
with these commands. Stage matching yalc builds of both packages beforehand.
Keep --pure last so yalc copies both packages without modifying node_modules.
Use local binaries throughout the benchmark.

```sh
yalc add porth-core porth-cli --pure
npm install --install-links ./.yalc/porth-core ./.yalc/porth-cli drizzle-orm@0.45.2
npm install --install-links -D vite@6 typescript@5 drizzle-kit@0.31
test -x node_modules/.bin/porth
./node_modules/.bin/porth --version
```

Keep .yalc/, yalc.lock, node_modules/, dist/, .porth/keystore/,
.porth/container-build/, .porth/dev-dist/ and credentials out of Git.
Use a Docker-shared project folder. Keep the signing password separate
from the key. On a fresh local checkout, stage the same yalc builds again.

Only for a local benchmark with a preloaded builder, use the following.

```sh
docker image inspect porth-builder:0.2.0 >/dev/null
./node_modules/.bin/porth build --builder-image porth-builder:0.2.0 --no-pull
test -s dist/app.apk
```
