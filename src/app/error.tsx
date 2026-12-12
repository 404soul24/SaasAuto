'use client';
import { KEY, LEGACY_KEY } from '@/lib/store';

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const message = error instanceof Error ? error.message : 'Erreur inconnue';
  return (
    <main className="mx-auto max-w-[640px] px-4 py-10">
      <h1 className="font-plate text-2xl font-semibold uppercase tracking-wide text-stamp">L’application a rencontré un problème</h1>
      <p className="mt-2 text-ink-2">{message}</p>
      <p className="mt-1 text-sm text-ink-2">Réessayez d’abord. Si l’erreur revient, effacez les données locales de démonstration puis rechargez — les véhicules, contrats et signatures enregistrés dans ce navigateur seront perdus.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button" onClick={() => retry()}
          className="inline-flex min-h-11 items-center rounded-lg bg-ink px-4 text-sm font-bold text-paper focus-visible:outline-3 focus-visible:outline-amber-600"
        >
          Réessayer
        </button>
        <button
          type="button"
          onClick={() => {
            try { localStorage.removeItem(KEY); localStorage.removeItem(LEGACY_KEY); } catch { /* ignore */ }
            window.location.reload();
          }}
          className="inline-flex min-h-11 items-center rounded-lg border border-line-strong bg-card px-4 text-sm font-bold focus-visible:outline-3 focus-visible:outline-amber-600"
        >
          Effacer les données locales et recharger
        </button>
      </div>
    </main>
  );
}
