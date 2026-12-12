# saasAuto

Location courte & moyenne durée — agence. Le comptoir d'abord : échéances dépassées,
remises et retours du jour, flotte en location / disponible, rentabilité par véhicule,
et l'état des lieux signé (8 zones, sévérités, photos horodatées, km/carburant,
différence remise → retour).

## Stack

Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · shadcn/ui-style primitives
(Radix Dialog, class-variance-authority, lucide-react). Données de démonstration
persistées en `localStorage` (clé `saasauto_redesign_v1`) ; réinitialisation démo
derrière confirmation, dans la zone démo de la navigation.

## Commands

```bash
npm install
npm run dev     # développement
npm run build   # build production
npm run start   # démarrer le build
npm run lint
npm run test:e2e  # (après build) captures desktop+mobile et 22 asserts comportementaux
```

## Structure

- `src/lib/domain.ts` — modèle métier inchangé (8 zones, sévérités, échéances) et
  règles pures : tri des échéances (dépassées d'abord), blocages de signature,
  nouveaux dommages au retour.
- `src/lib/store.tsx` — état client + persistance localStorage.
- `src/app/page.tsx` — accueil : dépassées, à venir ≤30 j, remises/retours du jour,
  flotte, rentabilité, création (véhicule/contrat) et écritures financières.
- `src/app/inspection/page.tsx` — état des lieux remise/retour : zones opérables au
  clavier, récapitulatif avant signature, signature client puis agent (tracé ou nom
  tapé), verrouillage après signature.
- `public/assets/` — logo, icône, schéma véhicule, photo de cour, photos de flotte,
  texture papier (générés sur mesure pour ce produit).
- `e2e/run.mjs` — preuves : captures `evidence/redesign-*.png` + asserts.
- `PRODUCT.md` — vérité produit ; `.impeccable/critique/` — snapshots de critiques.
