---
name: verify-saasauto
description: Verify saasAuto, the French short/medium-term rental-agency web UI (Next.js 16, home counter + état des lieux inspection), by launching a production build, driving real user journeys with Playwright, and capturing screenshot/text evidence. Use when asked to verify, prove, smoke-test, or regression-check saasAuto behavior after any change.
---

# Verify saasAuto

saasAuto is a web app for rental-agency staff in France. Two user surfaces:
`/` (today at the counter: overdue deadlines, today's handovers/returns, fleet,
profitability, finance entries, vehicle/contract creation) and
`/inspection?contract=<id>&kind=remise|retour` (8-zone état des lieux with
signature). All state is client-side: `src/lib/store.tsx` persists to
`localStorage` key `saasauto_redesign_v1` and seeds demo data (`src/lib/domain.ts`
`seed()`) when that key is absent. There is no server database, auth, or seed
script — a fresh browser context IS an empty data dir.

Read `features/README.md` in this skill first, then the feature file for the
journey you are proving. Feature files are the maintained map; do not invent
alternate paths.

All commands run from the repo root on Windows PowerShell (the repo's native
shell; script also works on POSIX via `npm`). Harness:
`.cursor/skills/verify-saasauto/scripts/control-saasauto.mjs` (Node ESM, uses
the repo's `playwright-core` + the ms-playwright Chromium build, same browser
discovery as `e2e/run.mjs`; override with `SAASAUTO_CHROME=<path>`).

## Launch

```powershell
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs start --port 4317
```

- If `.next/BUILD_ID` is missing, `start` runs `npm run build` first. If you
  changed app code, rebuild yourself (`npm run build`) before `start`, or
  `doctor` will refuse on build mismatch. Never verify against `next dev`
  output from this harness — it always serves the production build.
- `start` spawns the Next server directly (`node node_modules/next/dist/bin/next start -p 4317`, detached — not via `npm`, so the recorded pid is the listening process), records
  `{pid, port, url, buildId}` in `.cursor/skills/verify-saasauto/.run/server-4317.json`,
  waits for HTTP < 500, then opens headless Chromium, loads `/`, and waits for
  `Aujourd’hui au comptoir`. Ready means that marker is visible (hydrated +
  seeded), not merely that a process answers. Output: `READY {...}`.
- Ports are the isolation boundary: a second instance on another port
  (`--port 4318`) has a different origin, hence a different `localStorage`,
  and its own pid file. They share the read-only `.next` build, so do not run
  two `start`s with a rebuild in between.
- Seed data (relative to today, dates recomputed per load): vehicles
  `AA-123-AA` (assurance overdue 4 j), `BB-456-BB` (technique overdue 12 j),
  `CC-789-CC` (clean); contracts `ctr-demo` (S. Martin, AA-123-AA, remise
  capot Rayure + photo) and `ctr-retour` (L. Petit, CC-789-CC, empty
  inspections).

Teardown is `stop` (below) — it kills only the pid recorded by `start`.

## Doctor

```powershell
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs doctor --port 4317
```

One read-only check, run before driving and whenever anything looks off:
a helper-started instance exists for this port (refuses foreign `next dev`/
user instances), on-disk `.next/BUILD_ID` matches the running build, HTTP
answers < 500, and a fresh headless page reaches `Aujourd’hui au comptoir`
with seed plate `AA-123-AA` visible. Output: single JSON line
`{"ok":true,"url":...,"buildId":...,"pid":...,"seedVisible":true}`; any
mismatch exits non-zero with a `FAIL ...` reason. Fix = `stop`, rebuild if
code changed, `start`, `doctor` again.

## Drive

The harness drives the real UI with Playwright locators grounded in this repo
(ARIA roles/names first — `getByRole('button', {name:'RAS', exact:true})` —
then stable ids/data attributes: `[data-zone="capot"]`, `#reg-veh-2`,
`#fin-amount`, `#insp-km`, `#sig-typed`, `#diff-title`). Each `drive` run uses
a fresh browser context, so mutations never leak between runs and the seed is
recomputed from today. Scenarios mirror `e2e/run.mjs` asserts 1–7.

```powershell
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs drive deadlines --port 4317
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs drive signature-blocked --port 4317
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs drive signing --port 4317
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs drive return-diff --port 4317
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs drive fleet-admin --port 4317
```

Each scenario performs the user actions listed in its feature file, in order,
and prints `PASS <assert>` per observable result. Follow the feature file for
preconditions and exact expectations; a scenario that cannot reach its
precondition is a FAIL to report, not a step to skip or weaken.

The older whole-suite proof still exists and is complementary:
`npm run build` then `npm run test:e2e` (screenshots to `evidence/redesign-*.png`
plus 22 behavior asserts), and `npm test` for pure domain rules. Use the
single-scenario `drive` for feature proof; use `test:e2e` for full regression.

## Evidence

Every `drive` writes to `evidence/verify-saasauto/<scenario>/`:

- `result.txt` — every `PASS`/`FAIL` line, in order (the transcript).
- `page.txt` — `document.body.innerText` at the final state.
- `<state>.png` — full-page screenshot at the proving state
  (`home-deadlines.png`, `recap-blocked.png`, `signed.png`,
  `return-diff.png`, `home-fleet-admin.png`, or `failure.png` on failure).

Proof standard: exercise the real user path (clicks, fills, keyboard) — no
internal setters, no `localStorage` injection, no test-only endpoints.
Capture the action's resulting state (the screenshot shows the app identity
and the result), and verify side effects in a second user-facing view where
the feature file says so (e.g. regularize → fleet card stamp changes;
finance → profitability table net changes). Mutations are proven in the
fresh-context UI itself; persistence proof = reload within the same context
is NOT claimed by any scenario — say so if asked. No mocks: the only external
boundary is the static production server.

## Cleanup

```powershell
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs stop --port 4317
```

`stop` kills the recorded pid tree (`taskkill /T /F` on Windows) and removes
`.run/server-4317.json`. It never kills by process name and never touches
evidence: `evidence/verify-saasauto/**` survives cleanup by design — verify
the PNG/result.txt still exist after `stop` before reporting proof. Scratch
state beyond the pid file is only the headless browser profile, discarded
with each context. Run `stop` after every failed iteration too, so a broken
attempt does not strand a server/port.

## Helpers

- `scripts/control-saasauto.mjs` — `start|doctor|stop|drive <scenario>`
  (above). `drive` scenarios: `deadlines`, `signature-blocked`, `signing`,
  `return-diff`, `fleet-admin`. `--port` defaults to `$VERIFY_PORT` or 4317.
- `npm test` — domain invariants (`test/domain.test.mjs`).
- `npm run test:e2e` — full legacy suite (build first); owns port 4317 itself,
  so `stop` the helper instance before running it.
