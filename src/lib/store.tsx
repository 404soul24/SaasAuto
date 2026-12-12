'use client';
import * as React from 'react';
import { ZONES, emptyInsp, seed, type Echeances, type Inspection, type Kind, type Severity, type StoreShape } from './domain';

export const KEY = 'saasauto_redesign_v1';
export const LEGACY_KEY = 'saasauto_v1';

type Store = StoreShape & {
  storageError: string | null;
  updateInspection: (contractId: string, kind: Kind, fn: (insp: Inspection) => Inspection) => void;
  addVehicle: (v: StoreShape['vehicles'][number]) => void;
  addContract: (c: StoreShape['contracts'][number]) => void;
  addFinance: (f: StoreShape['finances'][number]) => void;
  setVehicleEcheance: (vehicleId: string, kind: keyof Echeances, iso: string) => void;
  reset: () => void;
};

const Ctx = React.createContext<Store | null>(null);

const str = (v: unknown) => (typeof v === 'string' ? v : '');

function repairZones(raw: unknown): Inspection['zones'] {
  const base = emptyInsp().zones;
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Record<string, unknown>;
  ZONES.forEach(z => {
    const r = src[z.id] && typeof src[z.id] === 'object' ? (src[z.id] as Record<string, unknown>) : null;
    if (!r) return;
    base[z.id] = {
      status: r.status === 'ok' || r.status === 'bad' ? r.status : null,
      sev: (r.sev === 1 || r.sev === 2 || r.sev === 3 ? r.sev : null) as Severity | null,
      photos: Array.isArray(r.photos)
        ? (r.photos as unknown[]).filter(p => p && typeof p === 'object').map(p => {
            const ph = p as Record<string, unknown>;
            return { ts: str(ph.ts), label: str(ph.label), ...(typeof ph.dataUrl === 'string' ? { dataUrl: ph.dataUrl } : {}) };
          })
        : [],
    };
  });
  return base;
}

function repairMeta(raw: unknown): Inspection['signatureMeta'] {
  if (!raw || typeof raw !== 'object') return undefined;
  const m = raw as Record<string, unknown>;
  const side = (v: unknown) => {
    if (!v || typeof v !== 'object') return undefined;
    const s = v as Record<string, unknown>;
    return { name: str(s.name), at: str(s.at) };
  };
  const client = side(m.client); const agent = side(m.agent);
  return client || agent ? { ...(client ? { client } : {}), ...(agent ? { agent } : {}) } : undefined;
}

function repairInspection(raw: unknown): Inspection {
  const base = emptyInsp();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const sig = r.signatures && typeof r.signatures === 'object' ? (r.signatures as Record<string, unknown>) : {};
  base.zones = repairZones(r.zones);
  base.signatures = { client: sig.client === true, agent: sig.agent === true };
  base.signedAt = typeof r.signedAt === 'string' ? r.signedAt : null;
  base.km = str(r.km); base.fuel = str(r.fuel);
  const meta = repairMeta(r.signatureMeta);
  if (meta) base.signatureMeta = meta;
  if (Array.isArray(r.history)) {
    base.history = (r.history as unknown[]).filter(h => h && typeof h === 'object').map(h => {
      const x = h as Record<string, unknown>;
      const hs = x.signatures && typeof x.signatures === 'object' ? (x.signatures as Record<string, unknown>) : {};
      const photos = Array.isArray(x.photos)
        ? (x.photos as unknown[]).filter(p => p && typeof p === 'object').map(p => {
            const ph = p as Record<string, unknown>;
            return { ts: str(ph.ts), label: str(ph.label), ...(typeof ph.dataUrl === 'string' ? { dataUrl: ph.dataUrl } : {}) };
          })
        : [];
      return {
        signedAt: typeof x.signedAt === 'string' ? x.signedAt : null,
        signatures: { client: hs.client === true, agent: hs.agent === true },
        signatureMeta: repairMeta(x.signatureMeta),
        zones: repairZones(x.zones),
        km: str(x.km), photos,
        unlockedAt: str(x.unlockedAt), reason: str(x.reason),
      };
    });
  }
  return base;
}

/** Repair a parsed payload; null only when the root isn't an object (irreparable -> seed). */
export function repairStore(p: unknown): StoreShape | null {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
  const r = p as Record<string, unknown>;
  const vehicles = (Array.isArray(r.vehicles) ? r.vehicles : []).filter(v => v && typeof v === 'object').map(v => {
    const x = v as Record<string, Record<string, unknown>>;
    const ech = (x.echeances && typeof x.echeances === 'object' ? x.echeances : {}) as Record<string, unknown>;
    return {
      ...x,
      id: str(x.id), immat: str(x.immat), marque: str(x.marque), modele: str(x.modele),
      echeances: { technique: str(ech.technique), assurance: str(ech.assurance), vignette: str(ech.vignette), vidange: str(ech.vidange) },
      ...(typeof x.photo === 'string' ? { photo: x.photo } : {}),
    };
  }) as StoreShape['vehicles'];
  const contracts = (Array.isArray(r.contracts) ? r.contracts : []).filter(c => c && typeof c === 'object') as unknown as StoreShape['contracts'];
  const finances = (Array.isArray(r.finances) ? r.finances : []).filter(f => f && typeof f === 'object') as unknown as StoreShape['finances'];
  const rawInsp = r.inspections && typeof r.inspections === 'object' && !Array.isArray(r.inspections) ? (r.inspections as Record<string, unknown>) : {};
  const inspections: StoreShape['inspections'] = {};
  contracts.forEach(c => {
    const entry = rawInsp[c.id] && typeof rawInsp[c.id] === 'object' ? (rawInsp[c.id] as Record<string, unknown>) : {};
    inspections[c.id] = { remise: repairInspection(entry.remise), retour: repairInspection(entry.retour) };
  });
  return { vehicles, contracts, finances, inspections };
}

function load(): StoreShape {
  // New key first, legacy as migration fallback; the persist effect rewrites legacy data under KEY.
  for (const key of [KEY, LEGACY_KEY]) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const repaired = repairStore(JSON.parse(raw));
      if (repaired) return repaired;
    } catch { /* try next key / seed */ }
  }
  return seed();
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = React.useState<StoreShape | null>(null);
  const [storageError, setStorageError] = React.useState<string | null>(null);

  React.useEffect(() => {
    // Client-only hydration; null data renders the skeleton, never an empty write.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setData(load());
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY) return;
      if (!e.newValue) { setData(seed()); return; }
      try {
        const repaired = repairStore(JSON.parse(e.newValue));
        if (repaired) setData(repaired);
      } catch { /* keep current data */ }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  React.useEffect(() => {
    if (data === null) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing external localStorage result into state
      setStorageError(prev => (prev === null ? prev : null));
    } catch {
      setStorageError('Enregistrement local impossible (stockage plein ou bloqué) — vos changements ne seront pas conservés après rechargement.');
    }
  }, [data]);

  const store = React.useMemo<Store | null>(() => {
    if (data === null) return null;
    return {
      ...data,
      storageError,
      updateInspection(contractId, kind, fn) {
        setData(prev => {
          if (prev === null) return prev;
          const cur = prev.inspections[contractId]?.[kind] ?? emptyInsp();
          const next = fn(structuredClone(cur));
          return {
            ...prev,
            inspections: {
              ...prev.inspections,
              [contractId]: {
                remise: prev.inspections[contractId]?.remise ?? emptyInsp(),
                retour: prev.inspections[contractId]?.retour ?? emptyInsp(),
                [kind]: next,
              },
            },
          };
        });
      },
      addVehicle(v) { setData(prev => (prev === null ? prev : { ...prev, vehicles: [...prev.vehicles, v] })); },
      addContract(c) {
        setData(prev => (prev === null ? prev : {
          ...prev,
          contracts: [...prev.contracts, c],
          inspections: { ...prev.inspections, [c.id]: prev.inspections[c.id] ?? { remise: emptyInsp(), retour: emptyInsp() } },
        }));
      },
      addFinance(f) { setData(prev => (prev === null ? prev : { ...prev, finances: [...prev.finances, f] })); },
      setVehicleEcheance(vehicleId, kind, iso) {
        setData(prev => (prev === null ? prev : {
          ...prev,
          vehicles: prev.vehicles.map(v => v.id === vehicleId ? { ...v, echeances: { ...v.echeances, [kind]: iso } } : v),
        }));
      },
      reset() {
        try { localStorage.removeItem(KEY); localStorage.removeItem(LEGACY_KEY); } catch { /* ignore */ }
        setStorageError(null);
        setData(seed());
      },
    };
  }, [data, storageError]);

  if (store === null) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4" aria-busy="true">
        <div className="w-full max-w-[560px] animate-pulse" role="status" aria-label="Chargement">
          <div className="h-8 w-2/3 rounded bg-line" />
          <div className="mt-4 h-4 w-1/2 rounded bg-line" />
          <div className="mt-6 h-28 rounded-xl bg-line" />
          <div className="mt-3 h-28 rounded-xl bg-line" />
          <p className="sr-only">Chargement de l’application…</p>
        </div>
      </div>
    );
  }

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = React.useContext(Ctx);
  if (!s) throw new Error('useStore hors StoreProvider');
  return s;
}
