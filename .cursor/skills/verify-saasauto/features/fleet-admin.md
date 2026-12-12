# Fleet admin: regularize, finance, create

Counter staff can regularize an overdue deadline, record income/expense per vehicle, and create vehicles and contracts, with inline guards against invalid input.

## Sub-features

- `fleet-regularize` sets a future deadline date and clears the vehicle's `Ne pas louer` stamp.
- `fleet-finance` adds a revenue entry and updates the vehicle's net in the profitability table.
- `fleet-create-vehicle` adds a vehicle by immatriculation and shows it in the fleet.
- `fleet-contract-guard` rejects a contract whose end date precedes its start date.

## How to get to it (user POV)

- Open `/` and scroll to `Flotte — en location / disponibles`; on a blocked vehicle card, set `Nouvelle date — <échéance>` and choose `Régulariser`.
- In `Rentabilité nette par véhicule`, fill the `Ajouter un revenu / une dépense` form (`#fin-vehicle`, `#fin-type`, `#fin-label`, `#fin-amount`) and choose `Ajouter l’écriture`.
- Open `Créer un véhicule ou un contrat` at the foot of home, fill `Nouveau véhicule` and choose `Créer le véhicule`, or fill `Nouveau contrat` and choose `Créer le contrat`.

## Driving it with control-saasauto

Preconditions:

- saasAuto is healthy at `http://127.0.0.1:4317` (`doctor` reports `ok:true`).
- Fresh browser context: `BB-456-BB` is `Ne pas louer`; `AA-123-AA` net is `660,00 €`.

- **Regularize.** On the `BB-456-BB` card (locate `#veh-veh-2`), fill `#reg-veh-2` with a date 30 days ahead and choose `Régulariser`. The card no longer shows `Ne pas louer` and shows `Disponible`.
- **Finance entry.** Fill `#fin-amount` `100`, `#fin-label` `Location rollout`, keep type `Revenu`, and choose `Ajouter l’écriture`. The profitability table shows `760,00` for `AA-123-AA`.
- **Create vehicle.** Open `Créer un véhicule ou un contrat`, fill `#nv-immat` `ZZ-999-ZZ`, `#nv-marque` `Test`, `#nv-modele` `Rollout`, and choose `Créer le véhicule`. `ZZ-999-ZZ` appears in the fleet.
- **Contract guard.** Fill `#nv-client` `Date Test`, `#nv-debut` `2026-12-20`, `#nv-fin` `2026-12-10`, and choose `Créer le contrat`. An inline alert (`avant le début`) appears and no contract is created.
- **Run all.** `node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs drive fleet-admin --port 4317` performs the four steps above in order and prints one `PASS` per observable result.
- **Proof.** The scenario writes `evidence/verify-saasauto/fleet-admin/home-fleet-admin.png` and `page.txt` from the post-run home state.

## Gotchas

- The `Régulariser` button stays disabled until a date is entered in `#reg-veh-2`; a past date keeps the vehicle blocked instead of clearing it.
- Blocked vehicles are disabled options in the contract vehicle select (`NE PAS LOUER`); choosing one is impossible until regularized.
- Empty deadline fields on vehicle creation default to +1 year, so a minimal vehicle does not pollute the overdue band.
- The contract date guard compares ISO strings; empty debut/fin default to today/+7 days and pass.
