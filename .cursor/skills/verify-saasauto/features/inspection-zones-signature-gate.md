# Inspection zones and signature gate

Staff assess each of the 8 vehicle zones from the schema or the zone list, and the signature dialog refuses to sign while any zone, kilometre, or fuel value is missing.

## How to get to it (user POV)

- Open `/inspection?contract=ctr-demo&kind=remise`, or choose `État des lieux` in the main navigation.
- Tab to a zone on the `Schéma — 8 zones` schema and press Enter/Space, click a schema zone, or choose it in the `Liste des zones`.
- Choose `Relire l’état des lieux (...)` to open the `Récapitulatif avant signature` dialog.
- Preconditions: `ctr-demo` kind `remise` in fresh seed state (fallback, empty DB, or just reset — see `../SKILL.md`).

## Gotchas

- Remise on `ctr-demo` can never sign in seed state: AA-123-AA's overdue assurance blocks it even if every zone is assessed. Use `sign-inspection` for a completable contract.
- Severity buttons stay disabled until `Dommage` is chosen for the zone.
- Wait for `#zone-title` text after zone selection (small screens scroll the panel into view) and briefly after Escape before asserting focus return; do not sleep-and-hope.
- Marking RAS fires a debounced server write; with no DB configured the `Enregistrement serveur impossible…` banner appears — expected in fallback mode, not a drive failure.
