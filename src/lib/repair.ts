import { ZONES, emptyInsp, type Contract, type Finance, type Inspection, type Severity, type StoreShape, type Vehicle } from './domain.ts';

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v
  : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v)
  : null;
const isoDate = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]) ? v : null;
};

/** Strict single-entity parsers (HTTP trust boundary): null on any bad shape. */
export function parseVehicle(raw: unknown): Vehicle | null {
  const x = obj(raw);
  if (!x || !str(x.id) || !str(x.immat)) return null;
  if (x.annee !== undefined && typeof x.annee !== 'string' && !(typeof x.annee === 'number' && Number.isFinite(x.annee))) return null;
  if (x.echeances !== undefined && !obj(x.echeances)) return null;
  if (x.photo !== undefined && typeof x.photo !== 'string') return null;
  const ech = obj(x.echeances) ?? {};
  return {
    id: str(x.id), immat: str(x.immat), marque: str(x.marque), modele: str(x.modele),
    annee: x.annee === undefined ? '' : (x.annee as Vehicle['annee']),
    echeances: { technique: str(ech.technique), assurance: str(ech.assurance), vignette: str(ech.vignette), vidange: str(ech.vidange) },
    ...(typeof x.photo === 'string' ? { photo: x.photo } : {}),
  };
}

export function parseContract(raw: unknown): Contract | null {
  const x = obj(raw);
  if (!x || !str(x.id) || !str(x.vehicleId) || !str(x.client)) return null;
  const debut = isoDate(x.debut), fin = isoDate(x.fin), prix = num(x.prix);
  if (!debut || !fin || prix === null) return null;
  return { id: str(x.id), vehicleId: str(x.vehicleId), client: str(x.client), debut, fin, prix };
}

export function parseFinance(raw: unknown): Finance | null {
  const x = obj(raw);
  if (!x || !str(x.id) || !str(x.vehicleId)) return null;
  if (x.type !== 'revenu' && x.type !== 'depense') return null;
  const amount = num(x.amount), date = isoDate(x.date);
  if (amount === null || !date) return null;
  return { id: str(x.id), vehicleId: str(x.vehicleId), type: x.type, label: str(x.label), amount, date };
}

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

/** Repair a parsed payload; null only when the root isn't an object (irreparable -> seed).
 *  Entities failing their strict parser are dropped (they could never be written safely). */
export function repairStore(p: unknown): StoreShape | null {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
  const r = p as Record<string, unknown>;
  const vehicles = (Array.isArray(r.vehicles) ? r.vehicles : []).map(parseVehicle).filter((v): v is Vehicle => v !== null);
  const contracts = (Array.isArray(r.contracts) ? r.contracts : []).map(parseContract).filter((c): c is Contract => c !== null);
  const finances = (Array.isArray(r.finances) ? r.finances : []).map(parseFinance).filter((f): f is Finance => f !== null);
  const rawInsp = r.inspections && typeof r.inspections === 'object' && !Array.isArray(r.inspections) ? (r.inspections as Record<string, unknown>) : {};
  const inspections: StoreShape['inspections'] = {};
  contracts.forEach(c => {
    const entry = rawInsp[c.id] && typeof rawInsp[c.id] === 'object' ? (rawInsp[c.id] as Record<string, unknown>) : {};
    inspections[c.id] = { remise: repairInspection(entry.remise), retour: repairInspection(entry.retour) };
  });
  return { vehicles, contracts, finances, inspections };
}

/** Repair one inspection (no store wrapper needed). */
export function repairInspectionOnly(raw: unknown): Inspection {
  return repairInspection(raw);
}
