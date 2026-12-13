# Deadlines and blocked handovers

The home counter leads with overdue deadlines, most overdue first, before anything due within 30 days, and a vehicle with an overdue deadline cannot start a remise.

## How to get to it (user POV)

- Open `/` (or `Aujourd’hui` in the main navigation).
- Touch an overdue row in the `Échéances dépassées, à traiter en premier` group to jump to that vehicle's fleet card (`#veh-<id>`).
- Preconditions: fresh seed (`BB-456-BB` technique overdue 12 j, `AA-123-AA` assurance overdue 4 j) — fallback mode, empty DB, or DB just reset (see `../SKILL.md`).

## Gotchas

- Seed deadlines are relative to today (`isoPlus`), so assert day counts and order, not absolute dates.
- `12 j` is BB-456-BB's technique deadline only on a fresh seed; after a `fleet-admin` run it changes, and in DB mode that persists across contexts — reset to seed before re-running.
- A blocked remise card still links to a consultable inspection; blocked means signature is impossible, not that the page is unreachable.
