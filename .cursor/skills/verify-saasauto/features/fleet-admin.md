# Fleet admin: regularize, finance, create

Counter staff can regularize an overdue deadline, record income/expense per vehicle, and create vehicles and contracts, with inline guards against invalid input.

## How to get to it (user POV)

- Open `/`: `Flotte — en location / disponibles` cards (regularize), `Rentabilité nette par véhicule` form (`#fin-vehicle`, `#fin-type`, `#fin-label`, `#fin-amount`), and `Créer un véhicule ou un contrat` at the foot of home.
- Preconditions: fresh seed — `BB-456-BB` is `Ne pas louer`, `AA-123-AA` net is `660,00 €` (fallback, empty DB, or just reset — see `../SKILL.md`).

## Gotchas

- The `Régulariser` button stays disabled until a date is entered in `#reg-veh-2`; a past date keeps the vehicle blocked instead of clearing it.
- Blocked vehicles are disabled options in the contract vehicle select (`NE PAS LOUER`); choosing one is impossible until regularized.
- Empty deadline fields on vehicle creation stay empty (`non renseignée`, no alert), so a minimal vehicle does not pollute the overdue band.
- The contract date guard compares ISO strings; empty debut/fin default to today/+7 days and pass.
