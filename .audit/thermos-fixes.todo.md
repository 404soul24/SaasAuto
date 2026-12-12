# Thermos fixes — goal: close all findings from the two thermos passes on the uncommitted Next.js rewrite

- [x] 1. Hydration: nullable store state, no empty write to localStorage, skeleton while loading, storage-write failures surfaced, cross-tab `storage` sync
- [x] 2. Migration: `load()` falls back to legacy key `saasauto_v1`, then writes under new key
- [x] 3. `vehicleBlock()`/`blockReason()` in domain.ts; re-check in `createContract`; default contract vehicle = first unblocked
- [x] 4. Signature integrity: unlock archives prior signed snapshot (append-only `history` + reason), persist typed signer name + timestamp, store photo data (downscaled), clear unsigned client mark on dialog dismiss
- [x] 5. Wrong-document fallback removed (`inspection/page.tsx:107` → `emptyInsp()`)
- [x] 6. Pure selectors in domain.ts (`contractsToday`, `activeContract`, `financeTotals`, `kmError`, `typedSignatureValid`, `signatureState`) + tests in test/domain.test.mjs
- [x] 7. Validation: `annee` range, `prix >= 0`, regularize rejects past date + per-kind date state, blank échéances stored as `''` (no fabricated dates)
- [x] 8. Load-time shape validation/repair + Next `error.tsx` boundary with reset path
- [x] 9. Parity: total-net row restored, fleet cards show all échéance dates (A/B guided mode: record decision, do not fake it)
- [x] 10. Structure: explicit `StoreShape` (not `ReturnType<typeof seed>`), seed/geometry split only if import churn stays small, `ZONES.length` everywhere (no hardcoded 8/7), seed vehicle `photo` field instead of immat-keyed map, shared input class/`Field`
- [x] 11. Hygiene: remove unused `@radix-ui/react-tabs`, default Next SVGs, duplicate icon; compress `texture-paper.png` + `car-schema-top.png`; `engines` pin; dead UI exports removed if zero consumers; `Plate` aria fix; Suspense wrapper removed
- [x] 12. e2e harness: free-port spawn of Next binary directly, kill process tree, fail fast without `.next`, guarded Chrome lookup
- [x] 13. Verify: `npm test`, lint, build; grep checks (old key only in migration, no hardcoded zone count)
