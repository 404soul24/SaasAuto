import type pg from 'pg';
import { emptyInsp, type Inspection, type Kind, type SignedSnapshot, type StoreShape } from './domain.ts';
import { repairInspectionOnly, repairStore } from './repair.ts';

// Server-side persistence (hybrid-prime). Entities pass the strict parsers in
// repair.ts, inspections pass repairInspectionOnly; DB credentials never leave the server.

type PhotoRow = { zone_id: string; ts: string | null; label: string | null; data_url: string | null };

const stripZonePhotos = (zones: Inspection['zones']): Inspection['zones'] => {
  const out = {} as Inspection['zones'];
  for (const [zid, z] of Object.entries(zones)) {
    out[zid as keyof Inspection['zones']] = { ...z, photos: (z.photos ?? []).map(p => ({ ts: p.ts, label: p.label })) };
  }
  return out;
};

/** Strip dataUrls from zone photos (current: photos table; history: flat `photos` list). */
function stripPhotos(insp: Inspection): Inspection {
  const history = insp.history?.map(h => ({ ...h, zones: stripZonePhotos(h.zones) }));
  return { ...insp, zones: stripZonePhotos(insp.zones), ...(history ? { history } : {}) };
}

/** Reattach dataUrls to history zone photos by ts+label match against the flat list. */
function reattachHistoryPhotos(h: SignedSnapshot): SignedSnapshot {
  const byKey = new Map(h.photos.map(p => [`${p.ts}|${p.label}`, p.dataUrl]));
  const zones = {} as SignedSnapshot['zones'];
  for (const [zid, z] of Object.entries(h.zones)) {
    zones[zid as keyof SignedSnapshot['zones']] = {
      ...z,
      photos: (z.photos ?? []).map(p => {
        const dataUrl = p.dataUrl ?? byKey.get(`${p.ts}|${p.label}`);
        return dataUrl ? { ...p, dataUrl } : p;
      }),
    };
  }
  return { ...h, zones };
}

async function insertPhotos(c: pg.PoolClient, contractId: string, kind: Kind, insp: Inspection) {
  for (const [zid, z] of Object.entries(insp.zones)) {
    for (const p of z.photos) {
      await c.query(
        `INSERT INTO photos(contract_id,kind,zone_id,ts,label,data_url) VALUES($1,$2,$3,$4,$5,$6)`,
        [contractId, kind, zid, p.ts, p.label, p.dataUrl ?? null],
      );
    }
  }
}

async function insertHistory(c: pg.PoolClient, contractId: string, kind: Kind, insp: Inspection) {
  const hist = insp.history ?? [];
  for (let i = 0; i < hist.length; i++) {
    await c.query(`INSERT INTO history VALUES($1,$2,$3,$4)`, [contractId, kind, i, JSON.stringify(hist[i])]);
  }
}

/** Insert a whole repaired store. Caller owns the transaction. Idempotent backfill
 *  is guarded by isEmptyStore + advisory lock in the backfill route. */
export async function insertStoreTx(c: pg.PoolClient, s: StoreShape) {
  for (const v of s.vehicles) {
    await c.query(
      `INSERT INTO vehicles(id,immat,marque,modele,annee,echeances,photo) VALUES($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT(id) DO NOTHING`,
      [v.id, v.immat, v.marque, v.modele, String(v.annee ?? ''), JSON.stringify(v.echeances ?? {}), v.photo ?? null],
    );
  }
  for (const ct of s.contracts) {
    await c.query(
      `INSERT INTO contracts(id,vehicle_id,client,debut,fin,prix) VALUES($1,$2,$3,$4::date,$5::date,$6)
       ON CONFLICT(id) DO NOTHING`,
      [ct.id, ct.vehicleId, ct.client, ct.debut || null, ct.fin || null, ct.prix],
    );
  }
  for (const f of s.finances) {
    await c.query(
      `INSERT INTO finances(id,vehicle_id,type,label,amount,date) VALUES($1,$2,$3,$4,$5,$6::date)
       ON CONFLICT(id) DO NOTHING`,
      [f.id, f.vehicleId, f.type, f.label, f.amount, f.date || null],
    );
  }
  for (const ct of s.contracts) {
    const pair = s.inspections[ct.id] ?? { remise: emptyInsp(), retour: emptyInsp() };
    for (const kind of ['remise', 'retour'] as Kind[]) {
      const insp = pair[kind];
      await c.query(
        `INSERT INTO inspections(contract_id,kind,payload) VALUES($1,$2,$3)
         ON CONFLICT(contract_id,kind) DO NOTHING`,
        [ct.id, kind, JSON.stringify(stripPhotos(insp))],
      );
      await insertPhotos(c, ct.id, kind, insp);
      await insertHistory(c, ct.id, kind, insp);
    }
  }
}

export async function isEmptyStore(c: pg.PoolClient): Promise<boolean> {
  const r = await c.query(`SELECT (SELECT count(*) FROM vehicles) + (SELECT count(*) FROM contracts) + (SELECT count(*) FROM finances) AS n`);
  return Number(r.rows[0].n) === 0;
}

/** Assemble the full StoreShape. Dates selected as text to avoid TZ shift from pg Date parsing. */
export async function loadStore(c: pg.PoolClient): Promise<StoreShape> {
  const [veh, ctr, fin, insp, photos, hist] = await Promise.all([
    c.query(`SELECT id,immat,marque,modele,annee,echeances,photo FROM vehicles ORDER BY seq`),
    c.query(`SELECT id,vehicle_id,client,debut::text AS debut,fin::text AS fin,prix FROM contracts ORDER BY seq`),
    c.query(`SELECT id,vehicle_id,type,label,amount,date::text AS date FROM finances ORDER BY seq`),
    c.query(`SELECT contract_id,kind,payload FROM inspections`),
    c.query(`SELECT contract_id,kind,zone_id,ts,label,data_url FROM photos ORDER BY id`),
    c.query(`SELECT contract_id,kind,payload FROM history ORDER BY contract_id,kind,idx`),
  ]);
  const vehicles = veh.rows.map(v => ({
    id: v.id, immat: v.immat, marque: v.marque, modele: v.modele,
    annee: /^\d{4}$/.test(v.annee ?? '') ? Number(v.annee) : (v.annee ?? ''),
    echeances: v.echeances, ...(v.photo ? { photo: v.photo } : {}),
  }));
  const contracts = ctr.rows.map(x => ({ id: x.id, vehicleId: x.vehicle_id, client: x.client, debut: x.debut, fin: x.fin, prix: Number(x.prix) }));
  const finances = fin.rows.map(x => ({ id: x.id, vehicleId: x.vehicle_id, type: x.type, label: x.label, amount: Number(x.amount), date: x.date }));
  const photosByKey = new Map<string, PhotoRow[]>();
  for (const p of photos.rows) {
    const k = `${p.contract_id}|${p.kind}|${p.zone_id}`;
    photosByKey.set(k, [...(photosByKey.get(k) ?? []), p]);
  }
  const histByKey = new Map<string, unknown[]>();
  for (const h of hist.rows) {
    const k = `${h.contract_id}|${h.kind}`;
    histByKey.set(k, [...(histByKey.get(k) ?? []), h.payload]);
  }
  const inspections: StoreShape['inspections'] = {};
  for (const ct of contracts) inspections[ct.id] = { remise: emptyInsp(), retour: emptyInsp() };
  for (const row of insp.rows) {
    const base = row.payload as Inspection;
    const inspObj: Inspection = { ...base, zones: {} as Inspection['zones'] };
    for (const [zid, z] of Object.entries(base.zones)) {
      const rows = [...(photosByKey.get(`${row.contract_id}|${row.kind}|${zid}`) ?? [])];
      inspObj.zones[zid as keyof Inspection['zones']] = {
        ...z,
        // Match by ts+label (stable key), positional only as last resort.
        photos: (z.photos ?? []).map(p => {
          const i = rows.findIndex(r => (r.ts ?? '') === p.ts && (r.label ?? '') === p.label && r.data_url);
          const hit = i >= 0 ? rows.splice(i, 1)[0] : rows.find(r => r.data_url);
          return hit?.data_url ? { ...p, dataUrl: hit.data_url } : p;
        }),
      };
    }
    const h = histByKey.get(`${row.contract_id}|${row.kind}`);
    if (h?.length) inspObj.history = (h as SignedSnapshot[]).map(reattachHistoryPhotos);
    if (!inspections[row.contract_id]) inspections[row.contract_id] = { remise: emptyInsp(), retour: emptyInsp() };
    inspections[row.contract_id][row.kind as Kind] = inspObj;
  }
  return repairStore({ vehicles, contracts, finances, inspections })!;
}

/** Replace one inspection (payload + photos + history) atomically. */
export async function upsertInspectionTx(c: pg.PoolClient, contractId: string, kind: Kind, raw: unknown): Promise<Inspection> {
  const insp = repairInspectionOnly(raw);
  await c.query(
    `INSERT INTO inspections(contract_id,kind,payload) VALUES($1,$2,$3)
     ON CONFLICT(contract_id,kind) DO UPDATE SET payload=EXCLUDED.payload`,
    [contractId, kind, JSON.stringify(stripPhotos(insp))],
  );
  await c.query(`DELETE FROM photos WHERE contract_id=$1 AND kind=$2`, [contractId, kind]);
  await c.query(`DELETE FROM history WHERE contract_id=$1 AND kind=$2`, [contractId, kind]);
  await insertPhotos(c, contractId, kind, insp);
  await insertHistory(c, contractId, kind, insp);
  return insp;
}

export async function truncateAllTx(c: pg.PoolClient) {
  await c.query(`TRUNCATE history, photos, inspections, finances, contracts, vehicles RESTART IDENTITY CASCADE`);
}
