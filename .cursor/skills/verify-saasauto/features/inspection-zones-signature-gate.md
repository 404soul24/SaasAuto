# Inspection zones and signature gate

Staff assess each of the 8 vehicle zones from the schema or the zone list, and the signature dialog refuses to sign while any zone, kilometre, or fuel value is missing.

## Sub-features

- `zones-keyboard` selects a schema zone with the keyboard (Enter/Space) and shows its panel.
- `zones-ras` marks a zone RAS with an `aria-pressed` toggle as the accessible state proof.
- `signature-gate-blocked` shows the recap first and blocks signing with a named reason while blockers remain.
- `signature-escape` closes the dialog with Escape and returns focus to the sign button.

## How to get to it (user POV)

- Choose `État des lieux` in the main navigation, or open `/inspection?contract=ctr-demo&kind=remise`.
- Tab to a zone on the `Schéma — 8 zones` schema and press Enter or Space, click a schema zone, or choose the zone in the `Liste des zones` list below the schema.
- Choose `Relire l’état des lieux (...)` to open the `Récapitulatif avant signature` dialog.

## Driving it with control-saasauto

Preconditions:

- saasAuto is healthy at `http://127.0.0.1:4317` (`doctor` reports `ok:true`).
- Fresh browser context on contract `ctr-demo`, kind `remise` (seed: most zones unassessed, vehicle blocked by overdue assurance).

- **Open inspection.** Load `/inspection?contract=ctr-demo&kind=remise` and wait for `[data-zone="capot"]`. Run `node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs drive signature-blocked --port 4317`.
- **Keyboard select.** Focus the `Capot` schema zone and press Enter. The panel heading `#zone-title` reads `Capot`.
- **Mark RAS.** Choose `RAS`. The button reports `aria-pressed="true"`.
- **Open recap.** Choose `Relire`. The `Récapitulatif avant signature` dialog appears.
- **Blocked.** Read the dialog. It shows `Signature impossible` naming the missing items, and no `Valider la signature client` button exists.
- **Escape.** Press Escape. The dialog closes and focus returns to a control whose text matches `Relire`.
- **Proof.** The scenario writes `evidence/verify-saasauto/signature-blocked/recap-blocked.png` (screenshot taken in the blocked recap) and `result.txt`.

## Gotchas

- Remise on `ctr-demo` can never sign in seed state: `AA-123-AA` has an overdue assurance, so the vehicle blocker applies even if every zone is assessed. Use `sign-inspection` for a completable contract.
- Severity buttons stay disabled until `Dommage` is chosen for the zone.
- `Escape` focus assertion reads `document.activeElement` text; allow a short wait after Escape before asserting.
- Zone selection on small screens scrolls the panel into view; wait for `#zone-title` text instead of sleeping.
