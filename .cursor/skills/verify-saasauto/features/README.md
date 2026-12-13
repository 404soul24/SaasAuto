# saasAuto verification map

Each feature file: H1, one user-visible-behavior paragraph, then exactly
`## How to get to it (user POV)` and `## Gotchas` (`test/verify-skill.test.mjs`
enforces this). Steps and assertions live in `../scripts/control-saasauto.mjs`;
its `PASS` lines are the observable results. Contract test also enforces that
the `drive` list in `../SKILL.md` matches the script scenarios.

Baseline: `doctor` must report `ok:true` before driving. DB-mode seed
isolation is not guaranteed by a fresh context — see `../SKILL.md` warnings.

## Features

- [Deadlines and blocked handovers](./deadlines.md) — `drive deadlines`
- [Inspection zones and signature gate](./inspection-zones-signature-gate.md) — `drive signature-blocked`
- [Sign an inspection](./sign-inspection.md) — `drive signing`
- [Return damage diff](./return-diff.md) — `drive return-diff`
- [Fleet admin: regularize, finance, create](./fleet-admin.md) — `drive fleet-admin`
