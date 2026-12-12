# saasAuto verification map

This directory is the maintained source for verifying the user-facing behavior of saasAuto. Read the index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Launch a production build at `http://127.0.0.1:4317` with the `start` command in `../SKILL.md` (builds first if `.next/BUILD_ID` is missing).
- Data isolation is a fresh browser context per drive: `localStorage` key `saasauto_redesign_v1` is absent, so `seed()` loads vehicles `AA-123-AA`, `BB-456-BB`, `CC-789-CC` and contracts `ctr-demo`, `ctr-retour`, with dates relative to today.
- Put the harness on call as `node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs`.
- Run `doctor` and require `ok:true` with the expected URL and build ID.
- Never drive an instance that was not started by this verification run (`doctor` refuses foreign instances).

## Driving conventions

- Start every recipe from the baseline state unless its preconditions say otherwise.
- Prefer ARIA roles and accessible names over CSS selectors; fall back to stable ids (`#reg-veh-2`, `#insp-km`) and `data-zone` attributes only where the feature file names them.
- Treat every command as literal. Keep quoted names, flags, and French copy unchanged (including typographic apostrophes).
- Run each journey as one `drive <scenario>` command; the scenario performs the listed user actions in order and prints `PASS` per observable result.
- Restore nothing between scenarios: each `drive` starts a fresh browser context. Do not remove proof artifacts during cleanup.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final screen.
- UI proof includes the scenario screenshot and `page.txt` under `evidence/verify-saasauto/<scenario>/`.
- Mutation proof includes a read-only second view of the stored value in the same run (fleet stamp, profitability net, signed banner).
- Record the feature ID and entry point used with every artifact (`result.txt` lines carry them).
- Report an unreachable path with the attempted command and the unmet precondition.
- Do not report a skipped entry point as verified through a different path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with control-saasauto` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Deadlines and blocked handovers](./deadlines.md) covers the overdue-first band, blocked remise CTA, and the no-all-clear rule.
- [Inspection zones and signature gate](./inspection-zones-signature-gate.md) covers keyboard zone selection, RAS toggling, and the blocked-signature recap.
- [Sign an inspection](./sign-inspection.md) covers completing all zones and both typed signatures to a locked, signed record.
- [Return damage diff](./return-diff.md) covers "Nouveaux dommages depuis la remise" for a return inspection.
- [Fleet admin: regularize, finance, create](./fleet-admin.md) covers deadline regularization, finance entries, and vehicle/contract creation guards.
