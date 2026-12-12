// Domain model carried over unchanged from app.js (8 zones, severities,
// remise/retour diff). Pure functions only; UI shells call these.
export type ZoneId = 'pcav' | 'capot' | 'avgg' | 'avd' | 'hab' | 'arr' | 'coffre' | 'pcar';
export type Severity = 1 | 2 | 3;
export type ZoneState = { status: 'ok' | 'bad' | null; sev: Severity | null; photos: { ts: string; label: string; dataUrl?: string }[] };
export type SignatureMeta = { client?: { name: string; at: string }; agent?: { name: string; at: string } };
export type SignedSnapshot = {
  signedAt: string | null; signatures: { client: boolean; agent: boolean }; signatureMeta?: SignatureMeta;
  zones: Record<ZoneId, ZoneState>; km: string; photos: { ts: string; label: string; dataUrl?: string }[];
  unlockedAt: string; reason: string;
};
export type Inspection = {
  zones: Record<ZoneId, ZoneState>;
  signatures: { client: boolean; agent: boolean };
  signedAt: string | null; km: string; fuel: string;
  signatureMeta?: SignatureMeta;
  history?: SignedSnapshot[];
};
export type Echeances = { technique: string; assurance: string; vignette: string; vidange: string };
export type Vehicle = { id: string; immat: string; marque: string; modele: string; annee: number | string; echeances: Echeances; photo?: string };
export type Contract = { id: string; vehicleId: string; client: string; debut: string; fin: string; prix: number };
export type Finance = { id: string; vehicleId: string; type: 'revenu' | 'depense'; label: string; amount: number; date: string };
export type Kind = 'remise' | 'retour';
export type StoreShape = {
  vehicles: Vehicle[]; contracts: Contract[]; inspections: Record<string, Record<Kind, Inspection>>; finances: Finance[];
};

// Zone ids/labels/descriptions are the unchanged inspection model; x/y/w/h only
// position the interactive overlays on the generated top-view schema artwork (360x520).
export const ZONES: { id: ZoneId; label: string; desc: string; x: number; y: number; w: number; h: number }[] = [
  { id: 'pcav', label: 'Pare-choc avant', desc: 'Regardez à hauteur de plaque, traces de frottement et capteurs.', x: 95, y: 26, w: 170, h: 48 },
  { id: 'capot', label: 'Capot', desc: 'Rayures, impacts de gravillons, enfoncements.', x: 95, y: 78, w: 170, h: 64 },
  { id: 'avgg', label: 'Avant gauche', desc: 'Aile avant gauche, rétroviseur, roue avant.', x: 62, y: 150, w: 52, h: 118 },
  { id: 'avd', label: 'Avant droit', desc: 'Aile avant droite, rétroviseur, roue avant.', x: 246, y: 150, w: 52, h: 118 },
  { id: 'hab', label: 'Habitacle', desc: 'Sièges, tableau de bord, écran, rangements.', x: 98, y: 222, w: 164, h: 132 },
  { id: 'arr', label: 'Latéraux arrière', desc: 'Portes arrière, roues arrière, bas de caisse.', x: 62, y: 360, w: 236, h: 52 },
  { id: 'coffre', label: 'Coffre', desc: 'Hayon, lunette arrière, intérieur du coffre.', x: 98, y: 404, w: 164, h: 50 },
  { id: 'pcar', label: 'Pare-choc arrière', desc: 'Bas de pare-choc, échappement, plaque arrière.', x: 98, y: 456, w: 164, h: 40 },
];
export const SEV_LABEL: Record<Severity, string> = { 1: 'Rayure', 2: 'Bosse', 3: 'Éclat / casse' };
export const ECH_LABEL: Record<keyof Echeances, string> = {
  technique: 'Visite technique', assurance: 'Assurance', vignette: 'Vignette', vidange: 'Vidange',
};

const pad2 = (n: number) => String(n).padStart(2, '0');
export function isoLocal(d: Date) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
export function isoPlus(days: number) { const d = new Date(); d.setDate(d.getDate() + days); return isoLocal(d); }
export function daysUntil(s?: string | null): number | null {
  if (!s) return null;
  const p = s.split('-').map(Number);
  const t = new Date(p[0], (p[1] || 1) - 1, p[2] || 1); t.setHours(0, 0, 0, 0);
  const n = new Date(); n.setHours(0, 0, 0, 0);
  return Math.round((t.getTime() - n.getTime()) / 86400000);
}
export function fmtDate(s?: string) {
  if (!s) return '—';
  const p = s.split('-').map(Number);
  return p.length === 3 ? `${pad2(p[2])}/${pad2(p[1])}/${p[0]}` : s;
}
export function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
export function fmtMoney(n: number) { return Number(n || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'; }
export const uid = (p: string) => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function emptyInsp(): Inspection {
  const zones = {} as Record<ZoneId, ZoneState>;
  ZONES.forEach(z => { zones[z.id] = { status: null, sev: null, photos: [] }; });
  return { zones, signatures: { client: false, agent: false }, signedAt: null, km: '', fuel: '' };
}

export type Deadline = { vehicleId: string; immat: string; kind: keyof Echeances; label: string; date: string; days: number; overdue: boolean };
/** Overdue band first (most overdue first), then upcoming within 30 days (soonest first). */
export function deadlinesOf(vehicles: Vehicle[]): { overdue: Deadline[]; upcoming: Deadline[] } {
  const all: Deadline[] = [];
  vehicles.forEach(v => {
    (Object.keys(ECH_LABEL) as (keyof Echeances)[]).forEach(k => {
      const date = v.echeances?.[k]; const d = daysUntil(date);
      if (d === null) return;
      if (d < 0) all.push({ vehicleId: v.id, immat: v.immat, kind: k, label: ECH_LABEL[k], date, days: d, overdue: true });
      else if (d <= 30) all.push({ vehicleId: v.id, immat: v.immat, kind: k, label: ECH_LABEL[k], date, days: d, overdue: false });
    });
  });
  const overdue = all.filter(a => a.overdue).sort((a, b) => a.days - b.days);
  const upcoming = all.filter(a => !a.overdue).sort((a, b) => a.days - b.days);
  return { overdue, upcoming };
}
/** All-clear is only true when nothing is overdue AND nothing is due within 30 days. */
export function isAllClear(vehicles: Vehicle[]) {
  const { overdue, upcoming } = deadlinesOf(vehicles);
  return overdue.length === 0 && upcoming.length === 0;
}

export function unassessedZones(insp: Inspection): string[] {
  return ZONES.filter(z => !insp.zones[z.id]?.status).map(z => z.label);
}
export function assessedCount(insp: Inspection): number {
  return ZONES.filter(z => insp.zones[z.id]?.status).length;
}
/** Signature gate: a real signature mark, every zone assessed, km + fuel recorded. */
export function canSign(insp: Inspection, hasSignatureMark: boolean): boolean {
  return hasSignatureMark && signatureBlockers(insp).length === 0;
}
/** Non-empty km that isn't digits-only; null when empty (missing is a blocker, not an invalid value). */
export function kmError(insp: { km: string }): string | null {
  const km = insp.km.trim();
  if (!km) return null;
  return /^\d+$/.test(km) ? null : 'kilométrage invalide (chiffres uniquement)';
}
const normName = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
/** Typed signature: >=3 normalized chars; with a client name, must contain its last token (surname). */
export function typedSignatureValid(name: string, clientName?: string): boolean {
  const n = normName(name);
  if (n.length < 3) return false;
  if (!clientName?.trim()) return true;
  const last = normName(clientName).split(/\s+/).pop() || '';
  return !last || n.includes(last);
}
export function signatureBlockers(insp: Inspection): string[] {
  const b: string[] = [];
  const un = unassessedZones(insp);
  if (un.length) b.push(`zones non évaluées : ${un.join(', ')}`);
  if (!insp.km.trim()) b.push('kilométrage manquant');
  else { const e = kmError(insp); if (e) b.push(e); }
  if (!insp.fuel.trim()) b.push('carburant manquant');
  return b;
}
/** Single source for the signature gate: blockers (incl. vehicle block) + ready flag. */
export function signatureState(insp: Inspection, opts: { vehBlocked?: string | null; mark?: boolean }): { blockers: string[]; ready: boolean } {
  const blockers = [...signatureBlockers(insp), ...(opts.vehBlocked ? [opts.vehBlocked] : [])];
  return { blockers, ready: !!opts.mark && blockers.length === 0 };
}
/** Most overdue deadline blocks rental; null when the vehicle may be rented. */
export function vehicleBlock(v: Vehicle): Deadline | null {
  return deadlinesOf([v]).overdue[0] ?? null;
}
export function blockReason(d: Deadline): string {
  return `${d.label} dépassée depuis ${-d.days} j (le ${fmtDate(d.date)})`;
}
export function contractsToday(contracts: Contract[], today: string = isoLocal(new Date())): { remises: Contract[]; retours: Contract[] } {
  return { remises: contracts.filter(c => c.debut === today), retours: contracts.filter(c => c.fin === today) };
}
export function activeContract(contracts: Contract[], vehicleId: string, today: string = isoLocal(new Date())): Contract | undefined {
  const matches = contracts.filter(c => c.vehicleId === vehicleId && c.debut <= today && today <= c.fin);
  return matches[matches.length - 1];
}
export function financeTotals(finances: Finance[], vehicleId: string): { rev: number; dep: number; net: number } {
  let rev = 0; let dep = 0;
  finances.filter(f => f.vehicleId === vehicleId).forEach(f => { if (f.type === 'revenu') rev += Number(f.amount) || 0; else dep += Number(f.amount) || 0; });
  return { rev, dep, net: rev - dep };
}
export function newDamages(remise: Inspection, retour: Inspection): string[] {
  const items: string[] = [];
  ZONES.forEach(z => {
    const r = remise.zones[z.id], t = retour.zones[z.id];
    if (t.status === 'bad' && (!r || r.status !== 'bad' || (t.sev || 0) > (r.sev || 0))) {
      items.push(`${z.label} — ${t.sev ? SEV_LABEL[t.sev] : 'Dommage'}${r && r.status === 'bad' ? ' (sévérité augmentée)' : ' (nouveau)'}`);
    }
  });
  return items;
}
export function photoCount(insp: Inspection): number {
  return ZONES.reduce((n, z) => n + (insp.zones[z.id]?.photos?.length || 0), 0);
}

export function seed(): StoreShape {
  const v1 = 'veh-demo'; const c1 = 'ctr-demo'; const c2 = 'ctr-retour';
  const remise = emptyInsp();
  remise.zones.capot = { status: 'bad', sev: 1, photos: [{ ts: new Date().toISOString(), label: 'Photo de démonstration' }] };
  remise.zones.pcav = { status: 'ok', sev: null, photos: [] };
  remise.zones.hab = { status: 'ok', sev: null, photos: [] };
  remise.km = '45210'; remise.fuel = '3/4';
  const retour = emptyInsp();
  retour.zones.capot = { status: 'bad', sev: 2, photos: [] };
  retour.zones.coffre = { status: 'bad', sev: 1, photos: [{ ts: new Date().toISOString(), label: 'Photo de démonstration' }] };
  retour.zones.pcav = { status: 'ok', sev: null, photos: [] };
  retour.km = '45480'; retour.fuel = '1/2';
  return {
    vehicles: [
      { id: v1, immat: 'AA-123-AA', marque: 'Peugeot', modele: '208', annee: 2023, photo: '/assets/veh-peugeot-208.jpg', echeances: { technique: isoPlus(20), assurance: isoPlus(-4), vignette: isoPlus(6), vidange: isoPlus(90) } },
      { id: 'veh-2', immat: 'BB-456-BB', marque: 'Renault', modele: 'Clio', annee: 2022, photo: '/assets/veh-renault-clio.jpg', echeances: { technique: isoPlus(-12), assurance: isoPlus(45), vignette: isoPlus(3), vidange: isoPlus(60) } },
      { id: 'veh-3', immat: 'CC-789-CC', marque: 'Citroën', modele: 'C3', annee: 2024, photo: '/assets/veh-citroen-c3.jpg', echeances: { technique: isoPlus(80), assurance: isoPlus(120), vignette: isoPlus(35), vidange: isoPlus(100) } },
    ],
    contracts: [
      { id: c1, vehicleId: v1, client: 'S. Martin', debut: isoPlus(0), fin: isoPlus(7), prix: 520 },
      { id: c2, vehicleId: 'veh-3', client: 'L. Petit', debut: isoPlus(-3), fin: isoPlus(0), prix: 380 },
    ],
    inspections: {
      [c1]: { remise, retour },
      [c2]: { remise: emptyInsp(), retour: emptyInsp() },
    },
    finances: [
      { id: uid('fin'), vehicleId: v1, type: 'revenu', label: 'Location S. Martin', amount: 520, date: isoPlus(0) },
      { id: uid('fin'), vehicleId: v1, type: 'revenu', label: 'Location week-end', amount: 340, date: isoPlus(-3) },
      { id: uid('fin'), vehicleId: v1, type: 'depense', label: 'Carburant', amount: 80, date: isoPlus(-2) },
      { id: uid('fin'), vehicleId: v1, type: 'depense', label: 'Entretien', amount: 120, date: isoPlus(-10) },
    ],
  };
}
