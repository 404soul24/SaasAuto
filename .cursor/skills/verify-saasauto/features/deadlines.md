# Deadlines and blocked handovers

The home counter leads with overdue deadlines, most overdue first, before anything due within 30 days, and a vehicle with an overdue deadline cannot start a remise.

## Sub-features

- `deadlines-overdue-first` shows the overdue band before the upcoming band, most overdue first.
- `deadlines-no-allclear` never shows the all-clear message while overdue or ≤30 j deadlines exist.
- `deadlines-blocked-remise` disables the remise CTA for a vehicle with an overdue deadline, naming the blocker.

## How to get to it (user POV)

- Open the app root `/` in a browser (or choose `Aujourd’hui` in the main navigation).
- Touch an overdue row in the `Échéances dépassées, à traiter en premier` group to jump to that vehicle's fleet card (`#veh-<id>`).

## Driving it with control-saasauto

Preconditions:

- saasAuto is healthy at `http://127.0.0.1:4317` (`doctor` reports `ok:true`).
- Fresh browser context: seed shows `BB-456-BB` technique overdue 12 j, `AA-123-AA` assurance overdue 4 j.

- **Open home.** Load `/` and wait for the heading. Run `node .cursor/skills/verify-saasauto/scripts/control-saasauto.mjs drive deadlines --port 4317`. The `ÉCHÉANCES DÉPASSÉES` band is visible.
- **Order.** Check document order. The scenario asserts `BB-456-BB` appears before the first `Visite technique` upcoming label, and `Aucune échéance dépassée ni à venir` is absent.
- **Elapsed days.** Read the most-overdue row. It shows `dépassée depuis 12 j`.
- **Blocked remise.** Read today's remises. `Remise bloquée — ne pas louer` is shown for `AA-123-AA` and no enabled `Démarrer la remise` button exists for it.
- **Proof.** Capture the home state. The scenario writes `evidence/verify-saasauto/deadlines/home-deadlines.png` and `page.txt`. Both artifacts identify saasAuto, `BB-456-BB`, and the blocked remise.

## Gotchas

- Seed deadlines are relative to today (`isoPlus`), so day counts are stable but calendar dates move; assert day counts and order, not absolute dates.
- `12 j` is BB-456-BB's technique deadline only on a fresh seed; after a `fleet-admin` run in the same browser context it changes — scenarios never share a context.
- A blocked remise card still links to a consultable inspection; blocked means signature is impossible, not that the page is unreachable.
