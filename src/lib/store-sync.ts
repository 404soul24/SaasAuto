import type { Dispatch, SetStateAction } from 'react';
import { seed, type Inspection, type Kind, type StoreShape } from './domain.ts';
import { repairStore } from './repair.ts';

export const KEY = 'saasauto_redesign_v1';
export const LEGACY_KEY = 'saasauto_v1';

const SERVER_ERROR_PREFIX = 'Enregistrement serveur impossible';

export function loadLocalIfPresent(): StoreShape | null {
  // New key first, legacy as migration fallback; the persist effect rewrites legacy data under KEY.
  for (const key of [KEY, LEGACY_KEY]) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const repaired = repairStore(JSON.parse(raw));
      if (repaired) return repaired;
    } catch { /* try next key / seed */ }
  }
  return null;
}

/** Demo seed is a policy, not a silent fallback: opt out with NEXT_PUBLIC_ALLOW_SEED_DEMO=0. */
export function seedOrEmpty(): StoreShape {
  return process.env.NEXT_PUBLIC_ALLOW_SEED_DEMO === '0'
    ? { vehicles: [], contracts: [], finances: [], inspections: {} }
    : seed();
}

export function loadLocal(): StoreShape {
  return loadLocalIfPresent() ?? seedOrEmpty();
}

export async function loadRemote(): Promise<StoreShape> {
  const res = await fetch('/api/store');
  if (!res.ok) throw new Error(`GET /api/store ${res.status}`);
  const j = await res.json();
  if (!j.empty && j.data) {
    const repaired = repairStore(j.data);
    if (repaired) return repaired;
  }
  // Empty DB: backfill once from localStorage if present, else demo seed (server-side idempotent).
  const payload = loadLocalIfPresent() ?? seedOrEmpty();
  const bf = await fetch('/api/store/backfill', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: payload }),
  });
  if (!bf.ok) throw new Error(`POST backfill ${bf.status}`);
  const bj = await bf.json();
  return repairStore(bj.data) ?? payload;
}

export type ApiFn = (path: string, init?: RequestInit) => Promise<Response | null>;

/** Fire-and-forget write-through: optimistic local state stays, failures surface in the banner. */
export function makeApi(setStorageError: Dispatch<SetStateAction<string | null>>): ApiFn {
  return async (path, init) => {
    try {
      const r = await fetch(path, init);
      if (!r.ok) throw new Error(`${path} ${r.status}`);
      // Clear only the server error; never mask a distinct localStorage-full error.
      setStorageError(prev => (prev?.startsWith(SERVER_ERROR_PREFIX) ? null : prev));
      return r;
    } catch {
      setStorageError(`${SERVER_ERROR_PREFIX} — vérifiez PostgreSQL (DATABASE_URL). Vos changements restent affichés dans ce navigateur, mais un rechargement depuis la base peut les remplacer.`);
      return null;
    }
  };
}

/** Debounced inspection writes; cancelAll() prevents pre-reset snapshots landing after a reset. */
export function makeInspectionScheduler(api: ApiFn) {
  const timers = new Map<string, { timer: ReturnType<typeof setTimeout>; snap: Inspection }>();
  return {
    schedule(contractId: string, kind: Kind, snap: Inspection) {
      const key = `${contractId}|${kind}`;
      const prev = timers.get(key);
      if (prev) clearTimeout(prev.timer);
      const timer = setTimeout(() => {
        const entry = timers.get(key);
        timers.delete(key);
        if (!entry) return;
        void api('/api/store/inspection', {
          method: 'PUT', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ contractId, kind, inspection: entry.snap }),
        });
      }, 250);
      timers.set(key, { timer, snap });
    },
    cancelAll() {
      for (const { timer } of timers.values()) clearTimeout(timer);
      timers.clear();
    },
  };
}
