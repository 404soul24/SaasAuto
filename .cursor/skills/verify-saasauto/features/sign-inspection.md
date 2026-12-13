# Sign an inspection

A complete inspection — all 8 zones assessed, kilometre and fuel recorded — can be signed by the client then the agent (drawn or typed), after which the record locks.

## How to get to it (user POV)

- Open `/inspection?contract=ctr-retour&kind=remise`, or pick `L. Petit — CC-789-CC` in the `Contrat` select.
- Assess every zone, enter `Kilométrage` and `Carburant`, then choose `Relire puis signer l’état des lieux (8/8)`, `Taper mon nom`, type the client name, `Valider la signature client`, type the agent name, `Signaler et terminer`.
- Preconditions: `ctr-retour` (L. Petit, CC-789-CC) has empty inspections and no vehicle blocker, in fresh seed state (fallback, empty DB, or just reset — see `../SKILL.md`).

## Gotchas

- The typed client name must contain the contract client's surname (`Petit`); a name without it stays invalid and the confirm button stays disabled.
- A drawn signature needs a real stroke (ink > threshold); a single dot does not enable validation — typed mode is the deterministic path for verification.
- After signing, zone/km/fuel controls lock; `Débloquer pour re-signer` is the only way back and requires a non-blank motif behind an explicit confirmation.
- Do not attempt this journey on `ctr-demo` remise: the overdue-assurance vehicle blocker makes signing impossible by design.
