<p align="center">
  <img src="public/assets/logo-wordmark.png" alt="saasAuto logo" width="280">
</p>

<h1 align="center">saasAuto</h1>

<p align="center">
  <strong>Counter-first operations for French short- &amp; medium-term rental agencies.</strong><br>
  Today's handovers and returns, overdue deadlines, fleet status, per-vehicle profitability,
  and a signed, evidentiary <em>état des lieux</em> (vehicle condition report).
</p>

<p align="center">
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-16.5.1-black" alt="Next.js 16.5.1"></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19.3-61DAFB" alt="React 19.3"></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5-3178C6" alt="TypeScript 5"></a>
  <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4" alt="Tailwind CSS v4"></a>
  <img src="https://img.shields.io/badge/Node-%3E%3D24-339933" alt="Node.js >= 24">
</p>

---

## Screenshots

**Home counter — deadlines, today's handovers/returns, fleet, profitability**

![saasAuto home counter on desktop: overdue deadlines first, then today's handovers and returns, fleet cards, and net profitability per vehicle](evidence/redesign-home-desktop.png)

**État des lieux — 8-zone inspection with return-vs-handover damage diff**

![saasAuto inspection screen on desktop: 8-zone vehicle diagram, per-zone damage assessment, timestamped photos, km/fuel, and signature gate](evidence/redesign-inspection-desktop.png)

**Mobile — built for one-handed use at the counter and curbside**

<p align="center">
  <img src="evidence/redesign-home-mobile.png" alt="saasAuto home counter on mobile" width="320">
</p>

## Features

| Area | What it does |
|---|---|
| **Deadlines (`Échéances`)** | Overdue items first (most overdue at the top), then everything due within 30 days. A vehicle with an overdue insurance, technical inspection, or vignette is blocked — *« Ne pas louer »* — and its handover cannot be signed until regularized. |
| **Today's handovers & returns (`Remises / Retours du jour`)** | The day's pickups and returns at a glance, each linking straight to its inspection. |
| **Signed état des lieux** | 8 zones assessed on a top-down vehicle diagram (keyboard-operable), damage type and severity per zone, timestamped photos, odometer and fuel level. Signature is gated: all zones assessed + numeric km + fuel + a real mark (hand-drawn or typed name) are required before a client-then-agent signature can lock the report. |
| **Return diff** | On return, new damage and increased severity since handover are highlighted automatically (*« Nouveaux dommages depuis la remise »*). |
| **Fleet (`Flotte`)** | Vehicles out on rent vs. available, with plate, client, return date, and one-click deadline regularization. |
| **Profitability (`Rentabilité`)** | Net result per vehicle (revenue − expenses), with manual income/expense entries. |
| **Demo data** | Ships with labelled demo data persisted in `localStorage` (key `saasauto_redesign_v1`), resettable behind a confirmation in the demo zone of the navigation. |

The business rules above are pure, framework-free functions in
[`src/lib/domain.ts`](src/lib/domain.ts) and are covered by unit tests in
[`test/domain.test.mjs`](test/domain.test.mjs).

## Tech Stack

| Layer | Choice |
|---|---|
| Framework | [Next.js 16](https://nextjs.org/) (App Router, Turbopack) |
| Language | TypeScript 5 |
| UI | React 19 · Tailwind CSS v4 · Radix Dialog · class-variance-authority · lucide-react |
| State | Client store with `localStorage` persistence ([`src/lib/store.tsx`](src/lib/store.tsx)) |
| Tests | Node test runner (domain) · Playwright-based e2e screenshots + behavioural assertions ([`e2e/run.mjs`](e2e/run.mjs)) |

## Quick Start

**Prerequisites:** Node.js `>= 24` and npm.

```bash
git clone https://github.com/404soul24/SaasAuto.git
cd SaasAuto
npm install
npm run dev
```

Then open:

- **Home counter** — <http://localhost:3000/>
- **État des lieux** — <http://localhost:3000/inspection>

## Commands

| Command | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm test` | Domain unit tests (`test/domain.test.mjs`) |
| `npm run test:e2e` | E2E checks — run after a build; captures desktop + mobile screenshots into `evidence/` and asserts behaviour |

## Project Structure

```text
saasauto/
├── src/
│   ├── app/
│   │   ├── page.tsx                 # Home counter (`/`)
│   │   ├── home.tsx                 # Home counter sections
│   │   ├── inspection/
│   │   │   ├── page.tsx             # État des lieux (`/inspection`)
│   │   │   └── inspection-client.tsx
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── shell.tsx                # App shell / navigation
│   │   └── ui/                      # Button, Dialog primitives
│   └── lib/
│       ├── domain.ts                # Pure business rules: deadlines, signature gate, return diff, finances
│       └── store.tsx                # Client state + localStorage persistence
├── public/assets/                   # Logo, vehicle photos, diagram, textures
├── evidence/                        # Screenshot evidence (e2e captures)
├── e2e/run.mjs                      # E2E: screenshots + behavioural assertions
├── test/domain.test.mjs             # Domain unit tests
└── PRODUCT.md                       # Product source of truth
```

## How It Works

1. **The home page leads with what needs attention** — overdue deadlines, then
   deadlines within 30 days, then today's handovers and returns. Fleet,
   profitability, and creation forms follow.
2. **Overdue = blocked.** A vehicle whose insurance, technical inspection, or
   vignette has expired cannot be handed over: the inspection stays consultable
   for a damage report, but signing a handover is blocked until the deadline is
   regularized.
3. **Inspections are signed, then locked.** All 8 zones must be assessed (with
   km and fuel recorded once for the whole report) before the recap; the client
   signs first, then the agent. Typed signatures store the signer name and
   timestamp. Unlocking archives a signed snapshot in the report history.
4. **Returns diff against handover.** New damage and worsened severity since
   the signed handover inspection are surfaced automatically.

## Limitations

- **Demo persistence only.** Data lives in the browser's `localStorage`; there
  is no backend or server persistence yet, and no real customer data.
- The previous A/B guided inspection modes were dropped in the redesign and
  are not yet restored (tracked follow-up in [`PRODUCT.md`](PRODUCT.md)).

## Documentation

- [`PRODUCT.md`](PRODUCT.md) — product purpose, constraints, and principles
- [`src/lib/domain.ts`](src/lib/domain.ts) — the domain model (types are the spec)

---

<p align="center">
  saasAuto — comptoir, remises, retours et rentabilité de la flotte.
</p>
