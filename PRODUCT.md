# Product

<!-- impeccable:product-schema 1 -->

## Platform

web — see `package.json`.

## Stack

User-decided (2026-12-12): Next.js + Tailwind CSS + shadcn/ui. Redesign is
prototyped screen-by-screen first (home/dashboard + inspection flow); app-wide
rollout only after the user approves the direction.

## Users

Rental agency staff in France, at the counter or curbside, handing vehicles
over and taking them back — often one-handed on a phone, sometimes interrupted
mid-inspection.

## Product Purpose

Run the daily work of a short/medium-term rental agency: today's handovers,
returns and overdue deadlines at a glance, vehicles out or idle, and an
evidentiary état des lieux proving condition at exchange, with a
return-vs-handover damage diff.

## Positioning

The inspection model is the product; everything else (fleet register,
deadlines, profitability) supports that evidentiary core. Model itself:
`src/lib/domain.ts` (types are the spec; do not re-list them here).

## Operating Context

Mechanically enforced, not restated here: deadline ordering and all-clear
(`domain.ts: deadlinesOf/isAllClear`, `test/domain.test.mjs`, `e2e/run.mjs`),
signature gate and recap (`signatureBlockers/canSign`), French UI vocabulary
(live in the page copy).

## Capabilities and Constraints

Preserved exactly (user instruction, 2026-12-12): inspection model, product
content/function and data shape — all in `src/lib/domain.ts` types and
`src/lib/store.tsx` (client store + `localStorage` key). Redesign the shell,
not the product. Server persistence is undecided.

Parity decision (2026-12-12, thermos fixes): the A/B guided modes were dropped
in the redesign and are NOT re-faked here — restoring them is a follow-up.
Intentional data-shape extensions since the preservation claim above:
`saasauto_v1` migrated to `saasauto_redesign_v1` on load; `Inspection` gains
optional `signatureMeta` (typed signer name + timestamp) and append-only
`history` (signed snapshot archived on unlock, with reason); zone photos may
carry a downscaled `dataUrl`. Blank vehicle échéances now store as `''`
(no fabricated +1 year date).

## Brand Commitments

- Binding: a distinct, visibly rental-specific brand, not generic slate/blue
  SaaS. The previous slate/blue/white admin look is an explicit anti-reference.
- Plain French operational copy; no mixed emoji/symbol iconography.

## Evidence on Hand

No real customer data, photography or testimonials. Never invent commercial
claims; demo content stays labeled demo. Evidence lives in `evidence/` and
`.impeccable/critique/` (dated snapshots, not instructions).

## Product Principles

1. Today's work first: due/overdue handovers and returns lead; creation forms
   are demoted; the fleet reads as vehicles out/idle, not a CRUD table.
2. Rental, not inventory admin: plates, odometer, fuel, keys and deadlines are
   first-class visual material.

(Evidence-integrity and accessibility mechanics — signature blockers, focus
trap/return, `aria-pressed`, keyboard zones — are encoded in `domain.ts`,
`test/domain.test.mjs` and `e2e/run.mjs`; fix failures there, not in prose.)

## Accessibility & Inclusion

WCAG AA contrast is the target; no automated contrast check exists yet.
Mechanics above are tested; known exception: `sm` buttons are 36px, below the
44px target used elsewhere.
