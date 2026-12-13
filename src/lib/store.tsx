'use client';
import * as React from 'react';
import { emptyInsp, type Echeances, type Inspection, type Kind, type StoreShape } from './domain';
import { repairStore } from './repair';
import { KEY, LEGACY_KEY, loadLocal, loadRemote, makeApi, makeInspectionScheduler } from './store-sync';

export { KEY, LEGACY_KEY } from './store-sync';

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

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = React.useState<StoreShape | null>(null);
  const [storageError, setStorageError] = React.useState<string | null>(null);
  const sync = React.useMemo(() => {
    const api = makeApi(setStorageError);
    return { api, ...makeInspectionScheduler(api) };
  }, []);
  const { api, schedule: scheduleInspection, cancelAll } = sync;

  React.useEffect(() => {
    // Client-only hydration; null data renders the skeleton, never an empty write.
    let alive = true;
    loadRemote().catch(() => loadLocal()).then(d => { if (alive) setData(d); });
    return () => { alive = false; };
  }, []);

  React.useEffect(() => {
    if (data === null) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing external localStorage result into state
      setStorageError('Enregistrement local impossible (stockage plein ou bloqué) — vos changements ne seront pas conservés après rechargement.');
    }
  }, [data]);

  const store = React.useMemo<Store | null>(() => {
    if (data === null) return null;
    return {
      ...data,
      storageError,
      updateInspection(contractId, kind, fn) {
        // fn runs on the freshest state inside the functional updater (never the
        // render-time snapshot); the computed snapshot is scheduled for the server.
        setData(prev => {
          if (prev === null) return prev;
          const cur = prev.inspections[contractId]?.[kind] ?? emptyInsp();
          const next = fn(structuredClone(cur));
          scheduleInspection(contractId, kind, next);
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
      addVehicle(v) {
        setData(prev => (prev === null ? prev : { ...prev, vehicles: [...prev.vehicles, v] }));
        void api('/api/vehicles', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ vehicle: v }) });
      },
      addContract(c) {
        setData(prev => (prev === null ? prev : {
          ...prev,
          contracts: [...prev.contracts, c],
          inspections: { ...prev.inspections, [c.id]: prev.inspections[c.id] ?? { remise: emptyInsp(), retour: emptyInsp() } },
        }));
        void api('/api/contracts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ contract: c }) });
      },
      addFinance(f) {
        setData(prev => (prev === null ? prev : { ...prev, finances: [...prev.finances, f] }));
        void api('/api/finances', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ finance: f }) });
      },
      setVehicleEcheance(vehicleId, kind, iso) {
        setData(prev => (prev === null ? prev : {
          ...prev,
          vehicles: prev.vehicles.map(v => v.id === vehicleId ? { ...v, echeances: { ...v.echeances, [kind]: iso } } : v),
        }));
        void api('/api/vehicles/echeance', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ vehicleId, kind, iso }) });
      },
      reset() {
        cancelAll();
        void (async () => {
          const r = await api('/api/store/reset', { method: 'POST' });
          if (!r) return;
          const j = await r.json().catch(() => null);
          const repaired = j?.data ? repairStore(j.data) : null;
          if (repaired) setData(repaired);
          try { localStorage.removeItem(KEY); localStorage.removeItem(LEGACY_KEY); } catch { /* ignore */ }
        })();
      },
    };
  }, [data, storageError, api, scheduleInspection, cancelAll]);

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
