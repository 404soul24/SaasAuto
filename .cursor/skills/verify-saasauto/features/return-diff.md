# Return damage diff

On a return inspection, staff see which damage is new or worse since the handover remise, so only genuinely new damage is charged.

## How to get to it (user POV)

- Open `/inspection?contract=ctr-demo&kind=retour`, or choose `Retour` in the `Type d’état des lieux` toggle.
- Read the `Nouveaux dommages depuis la remise` section at the top of the page.
- Preconditions: fresh seed `ctr-demo` — remise capot `Rayure` sev 1; retour capot `Bosse` sev 2 plus coffre `Rayure` sev 1 (fallback, empty DB, or just reset — see `../SKILL.md`).

## Gotchas

- The diff compares the stored remise inspection for the same contract; signing or editing the remise changes the baseline. Always start fresh, and in DB mode also reset to seed, since edits persist server-side across contexts.
- Switching kind with the `Remise`/`Retour` toggle keeps the selected contract; if the diff section is missing, assert the toggle state before suspecting the data.
- A zone that was bad at remise and RAS at return is not listed (improvement is not damage); absence of such a zone is expected, not a failure.
