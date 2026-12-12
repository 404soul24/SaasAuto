# Sign an inspection

A complete inspection — all 8 zones assessed, kilometre and fuel recorded — can be signed by the client then the agent (drawn or typed), after which the record locks.

## Sub-features

- `sign-complete-zones` marks all 8 zones RAS, filling the progress to 8/8.
- `sign-typed-client` refuses an empty typed client name and accepts the contract client's name.
- `sign-typed-agent` completes the agent signature and locks the record.

## How to get to it (user POV)

- Open `/inspection?contract=ctr-retour&kind=remise`, or pick the `L. Petit — CC-789-CC` contract in the `Contrat` select on the inspection page.
- Assess every zone (schema, zone list, or `Zone suivante`), enter `Kilométrage` and `Carburant`, then choose `Relire puis signer l’état des lieux (8/8)`.
- In the dialog choose `Taper mon nom`, type the client name, choose `Valider la signature client`, then type the agent name and choose `Signaler et terminer`.

## Driving it with control-saasauto

Preconditions:

- saasAuto is healthy at `http://127.0.0.1:4317` (`doctor` reports `ok:true`).
- Fresh browser context; contract `ctr-retour` (L. Petit, CC-789-CC) has empty inspections and no vehicle blocker.

- **Open a completable contract.** Load the inspection page and select contract `ctr-retour`. Run `node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs drive signing --port 4317`.
- **Assess all zones.** For each of `pcav, capot, avgg, avd, hab, arr, coffre, pcar`, open the zone and choose `RAS`. The header reaches `8/8 zones évaluées`.
- **Record km/fuel.** Fill `#insp-km` with `38200` and `#insp-fuel` with `3/4`.
- **Open signature.** Choose `Relire`. The recap shows no `Signature impossible`; choose `Taper mon nom`.
- **Client step.** With `#sig-typed` blank, `Valider la signature client` is disabled. Fill `L. Petit`; the button enables. Choose it. The dialog now asks `Signature de l’agent`.
- **Agent step.** Fill `#sig-typed` with `Agent Comptoir` and choose `Signaler et terminer`. The banner `État des lieux remise signé` appears and the record shows locked.
- **Proof.** The scenario writes `evidence/verify-saasauto/signing/signed.png` and `page.txt` showing the signed, locked state.

## Gotchas

- The typed client name must contain the contract client's surname (`Petit`); a name without it stays invalid and the confirm button stays disabled.
- A drawn signature needs a real stroke (ink > threshold); a single dot does not enable validation — typed mode is the deterministic path for verification.
- After signing, zone/km/fuel controls lock; `Débloquer pour re-signer` is the only way back and it cancels the signatures behind an explicit confirmation.
- Do not attempt this journey on `ctr-demo` remise: the overdue-assurance vehicle blocker makes signing impossible by design.
