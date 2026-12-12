# Return damage diff

On a return inspection, staff see which damage is new or worse since the handover remise, so only genuinely new damage is charged.

## Sub-features

- `return-diff-new` lists a zone damaged at return but RAS/absent at remise as new.
- `return-diff-worse` lists a zone whose severity increased since remise.

## How to get to it (user POV)

- Open `/inspection?contract=ctr-demo&kind=retour`, or choose `Retour` in the `Type d’état des lieux` toggle on the inspection page.
- Read the `Nouveaux dommages depuis la remise` section at the top of the page.

## Driving it with control-saasauto

Preconditions:

- saasAuto is healthy at `http://127.0.0.1:4317` (`doctor` reports `ok:true`).
- Fresh browser context: seed `ctr-demo` remise has capot `Rayure` (sev 1) and retour has capot `Bosse` (sev 2) plus coffre `Rayure` (sev 1, new).

- **Open return.** Load `/inspection?contract=ctr-demo&kind=retour` and wait for `Nouveaux dommages depuis la remise`. Run `node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs drive return-diff --port 4317`.
- **Read diff.** Inspect the section under `#diff-title`. It contains `Coffre` (new at return) and `Capot` (bad at return, more severe than the remise `Rayure`).
- **Proof.** The scenario writes `evidence/verify-saasauto/return-diff/return-diff.png` and `page.txt`; both show the diff section with `Coffre` and `Capot`.

## Gotchas

- The diff compares the stored remise inspection for the same contract; signing or editing the remise in the same context changes the baseline — always start from a fresh context.
- Switching kind with the `Remise`/`Retour` toggle keeps the selected contract; assert the toggle state if the diff section is missing.
- A zone that was bad at remise and RAS at return is not listed (improvement is not damage); absence of such a zone is expected, not a failure.
