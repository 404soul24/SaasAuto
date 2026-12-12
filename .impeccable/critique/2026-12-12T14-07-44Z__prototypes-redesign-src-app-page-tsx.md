---
target: redesign prototype home+inspection
total_score: 31
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 0
target_identity: "file:C:\\Users\\lenovo\\.t3\\projects\\saasauto\\prototypes\\redesign\\src\\app\\page.tsx"
target_fingerprint: "sha256:037ae48901b9e1439d7d98dcb26f534ef8b203ae755fe399150d3cefe6c8ae19"
target_path: "C:\\Users\\lenovo\\.t3\\projects\\saasauto\\prototypes\\redesign\\src\\app\\page.tsx"
timestamp: 2026-12-12T14-07-44Z
slug: prototypes-redesign-src-app-page-tsx
---
# Critique: saasAuto redesign prototype (home + inspection, Next.js)

Method: dual-agent (A: ses_d957a440bffeO0p5vZMsycc5d7 · B: ses_d957a43c8ffejr2BXpvlBjEO2f)

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 4 | Overdue-first bands, `n/8` progressbar + live region, named blockers at three levels, signed/blocked/diff banners |
| 2 | Match System / Real World | 4 | Exact French rental vocabulary: plaques, échéances by name, J−x, RAS/Dommage, Rayure/Bosse/Éclat, remise vs retour |
| 3 | User Control and Freedom | 2 | Cancel/erase/back-to-client-signature and confirmed reset present; no photo removal, no undo, no re-sign path after lock |
| 4 | Consistency and Standards | 3 | Systematic plate/stamp/button grammar, ≥44px targets, focus rings; residual: anchor nav never active |
| 5 | Error Prevention | 3 | Signature gate (zones+km+fuel+vehicle), blocked remise at three levels, duplicate-plate guard, signed lock; residual: creation defaults |
| 6 | Recognition Rather Than Recall | 3 | Blockers name missing zones, per-zone recap, zone list mirrors diagram; km/fuel repeated per zone panel |
| 7 | Flexibility and Efficiency of Use | 3 | Keyboard zones + button-list equivalent, typed signature, deadline anchors to fleet cards; no bulk-RAS |
| 8 | Aesthetic and Minimalist Design | 3 | Clear hierarchy desktop+mobile; residual noise: km/fuel inside every zone panel |
| 9 | Error Recovery | 3 | Actionable named errors (zone, km digits, expected surname, dated overdue reason); km error not aria-linked to field |
| 10 | Help and Documentation | 3 | Point-of-use help everywhere (tab-to-zone, severity gating, km-once note, ink hint); no standalone help |
| **Total** | | **31/40** | **Good — solid foundation (was 15/40 on the vanilla app)** |

## Design Specificity Verdict

**LLM assessment**: Strongly domain-specific, PASS. French plates as type/UI (Oswald plate font, blue F-band), regulatory deadlines by French name, metaphor-matched DÉPASSÉ / NE PAS LOUER stamps, top-down car schema with physical per-zone instructions, remise-vs-retour damage diff, rentabilité per plate. Ordering encodes the job (deadlines → today's jobs → fleet → money), not a dashboard template. Residual generic layer is limited to the shell nav and the collapsed creation stubs.

**Deterministic scan**: Exit 0, zero findings (`[]`) on `prototypes/redesign/src`. Detector blind spot noted by Assessment B: responsive breaks in screenshots are outside its markup scan; none remained in final screenshots beyond the intentional, hinted scrollable table.

**Visual overlays**: None. Evidence is real rendered screenshots (desktop 1440 + mobile 390, home + inspection) produced by `prototypes/redesign/shots.mjs` against the production build, plus a 17-assert Playwright behavior run on the same build.

## Overall Impression

The redesign keeps the inspection model byte-for-byte (8 zones, severities, diff) and rebuilds the shell around the agency's day. Evidence integrity is now structural: overdue deadlines sort first and can never read as all-clear; a remise for a NE PAS LOUER vehicle is blocked on the home card, in the inspection banner, and at signature; signing requires an inked or correctly typed mark, all 8 zones, and digits-only km; signed records lock. Biggest remaining gap is production scope, not prototype scope: remedy paths (regularize a deadline, re-sign, delete a photo) are named in copy but not yet built.

## What's Working

1. **Safety logic is systemic, in pure domain functions** (`domain.ts`: `deadlinesOf`, `isAllClear`, `signatureBlockers`, `canSign`, `newDamages`) reused by home, fleet stamps, job cards, and the signature gate — fixes cannot drift between screens.
2. **Defense in depth on the blocked vehicle**: disabled dated CTA on the job card, `role="alert"` banner in inspection, blocker merged into the recap dialog.
3. **Accessibility is real, not decorative**: keyboard-operable SVG zones (Enter/Space) plus an equivalent button list, `aria-pressed` on true toggles, `aria-current` on selection, Radix focus trap/Escape/focus-return (runtime-verified: Escape returns focus to the sign button), typed-signature alternative validated against the contract surname.
4. **The return diff surfaces before the form**, naming new vs worsened damage — the dispute moment, handled by the system instead of memory.

## Priority Issues

No P0 or P1 issues remain (verified round 3, both assessments).

- **[P2] Remedy paths promised by copy do not exist yet**: "Régularisez avant toute remise" has no deadline-editing path; the signed-lock banner promises re-signing with no button. Before production/legal release.
- **[P2] Photos cannot be removed** once added; a wrong photo persists into the recap count.
- **[P2] km error not aria-linked to its field** (`aria-invalid`/`aria-describedby` absent); SR and glare users get weaker association.
- **[P3] Cumulative micro-frictions**: pale disabled blocked-CTA in sunlight, mode-switch and back-to-client signature resets are silent, typed-name alert not field-linked, desktop table tab-stop where nothing scrolls, new-vehicle demo defaults.

## Persona Red Flags

**Jordan (first-timer)**: Blocked-remise card explains itself with a dated reason; typed-name requirement is stated inline when wrong; residual: "constat vs remise" distinction and km/fuel-once scope need one reading pass.

**Sam (accessibility-dependent)**: Zones operable by keyboard twice over (diagram + list), progressbar with `aria-valuenow`, live-region count, text marks beside color, focus ring on SVG zones, typed signature rescue. Residual: km error association, disabled CTA not focusable (reason in adjacent text).

**Casey (distracted mobile)**: Nav wraps instead of clipping, zone tap scrolls the panel into view, blocked CTA is honest about why, table scroll is hinted with fade + text. Residual: signature CTA sits after the 8-zone panel (no sticky shortcut), NET column needs a horizontal swipe.

## Minor Observations

- Fleet nav icon and anchor-active states are cosmetic leftovers.
- Rentabilité demo rows show 0,00 € for two vehicles — truthful demo data, reads unfinished.
- Seed demo photos are honestly labelled "Photo de démonstration" and dated by addition, never presented as captures.

## Questions to Consider

- Approve the job-card board direction, or take the license-plate world (the named pick alternate) instead?
- At rollout: build the remedy paths (regularize deadline, re-sign, delete photo) before or after migrating the remaining screens (full vehicle/contract forms, finances entry)?
