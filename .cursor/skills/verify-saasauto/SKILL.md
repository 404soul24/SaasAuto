---
name: verify-saasauto
description: Verify saasAuto (Next.js 16, home counter + état des lieux inspection) by driving a production build with Playwright and capturing screenshot/text evidence. Use when asked to verify, prove, smoke-test, or regression-check saasAuto behavior after any change.
---

# Verify saasAuto

```powershell
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs start --port 4317
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs doctor --port 4317
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs drive deadlines --port 4317
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs drive signature-blocked --port 4317
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs drive signing --port 4317
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs drive return-diff --port 4317
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs drive fleet-admin --port 4317
node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs stop --port 4317
```

`start` builds if `.next/BUILD_ID` is missing, then serves the production build (never `next dev`) and waits for home to hydrate. `doctor` refuses foreign instances and build mismatches; its failures name the fix (`stop`, rebuild, `start`). Rebuild yourself after code changes before `start`/`doctor`. `stop` kills only the recorded pid and never touches `evidence/`.

Read `features/README.md`, then the feature file for the journey. Its `Gotchas` are the only prose here the script cannot encode; the `drive` code and its `PASS` lines are the recipe.

## Warnings the script cannot enforce

- **DB mode leaks.** With a reachable `DATABASE_URL`, a fresh browser context is not isolation: Postgres wins on load and mutations persist across drives and ports. Reset to seed first (demo reset UI or `POST /api/store/reset`, refused unless `ALLOW_RESET=1` and the DB name is non-prod) for any scenario needing seed state. In fallback mode (DB unreachable or empty) fresh contexts are deterministic.
- **Proof standard.** Exercise the real user path (clicks, fills, keyboard). No internal setters, no `localStorage` injection, no test-only endpoints. A scenario that cannot reach its precondition is a FAIL to report, not a step to skip or weaken.
- **Server persistence is not claimed by any drive.** Writes are optimistic local updates plus fire-and-forget API calls, so a drive can PASS while the server write failed. That failure surfaces only via the `Enregistrement serveur impossible — vérifiez PostgreSQL (DATABASE_URL)…` banner (`role="alert"`); its absence from `page.txt` on a mutating drive means the write path answered. Say so if asked.
- **Cleanup.** Run `stop` after every failed iteration too, so no server/port is stranded. Check `result.txt`/`page.txt`/PNG still exist under `evidence/verify-saasauto/<scenario>/` after `stop` before reporting proof.
