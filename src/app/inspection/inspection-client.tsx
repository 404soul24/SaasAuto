'use client';
// État des lieux: same zone model as app.js (ZONES). Zones are keyboard-operable
// buttons; every toggle exposes aria-pressed; signature is dialog-trapped,
// recap-first, and blocked on blank marks or unassessed zones.
import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Camera, Check, Eraser, PenLine, ShieldCheck, TriangleAlert, Type, X } from 'lucide-react';
import { Plate, Shell } from '@/components/shell';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useStore } from '@/lib/store';
import {
  ZONES, SEV_LABEL, assessedCount, blockReason, emptyInsp, fmtDateTime, kmError, newDamages, photoCount, signatureState, typedSignatureValid, vehicleBlock,
  type Inspection, type Kind, type Severity,
} from '@/lib/domain';
import { cn, inputCls } from '@/lib/utils';

const ZONE_COUNT = ZONES.length;
const SHORT: Partial<Record<string, string>> = {
  avgg: 'Avant G', avd: 'Avant D', arr: 'Arrière lat.', pcar: 'Pare-choc ar.', pcav: 'Pare-choc av.',
};

/** Downscale a picked photo to max 800px JPEG dataUrl; label-only fallback on any failure. */
async function photoFromFile(f: File): Promise<{ ts: string; label: string; dataUrl?: string }> {
  const ts = new Date().toISOString();
  try {
    const bmp = await createImageBitmap(f);
    const scale = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bmp.width * scale));
    canvas.height = Math.max(1, Math.round(bmp.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ts, label: f.name };
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    return { ts, label: f.name, dataUrl: canvas.toDataURL('image/jpeg', 0.7) };
  } catch { return { ts, label: f.name }; }
}

function CarDiagram({ insp, current, onSelect }: { insp: Inspection; current: number; onSelect: (i: number) => void }) {
  return (
    <svg viewBox="0 0 360 520" className="mx-auto h-auto w-full max-w-[320px]" role="group" aria-label={`Schéma du véhicule — ${ZONE_COUNT} zones inspectables au clavier`}>
      {/* registration crosshairs (design-annual raise) + construction grid */}
      {['M14 14 h18 M23 5 v18', 'M328 14 h18 M337 5 v18', 'M14 506 h18 M23 497 v18', 'M328 506 h18 M337 497 v18'].map(d => (
        <path key={d} d={d} stroke="#b9ab8d" strokeWidth="1.5" fill="none" aria-hidden />
      ))}
      <image href="/assets/car-schema-top.png" x="0" y="0" width="360" height="520" preserveAspectRatio="xMidYMid meet" aria-hidden />
      {ZONES.map((z, i) => {
        const s = insp.zones[z.id];
        const sel = i === current;
        const fill = s.status === 'bad' ? '#f6c9bd' : s.status === 'ok' ? '#bfe3cd' : '#ffffff';
        const fillOpacity = s.status ? 0.55 : 0.14;
        const stroke = s.status === 'bad' ? '#b3341f' : s.status === 'ok' ? '#2e7d4f' : '#8fa396';
        const side = z.id === 'avgg' || z.id === 'avd';
        const mark = s.status === 'bad' ? ' ⚠' : s.status === 'ok' ? ' ✓' : side ? '' : ` ${i + 1}`;
        const stateTxt = s.status === 'bad' ? `dommage${s.sev ? `, ${SEV_LABEL[s.sev]}` : ''}` : s.status === 'ok' ? 'RAS' : 'non évaluée';
        return (
          <g
            key={z.id}
            className="zone-btn"
            role="button"
            tabIndex={0}
            aria-current={sel || undefined}
            aria-label={`Zone ${i + 1} sur ${ZONE_COUNT} : ${z.label}, ${stateTxt}${sel ? ', sélectionnée' : ''}`}
            data-zone={z.id}
            onClick={() => onSelect(i)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(i); } }}
          >
            <rect x={z.x} y={z.y} width={z.w} height={z.h} rx="14" fill={fill} fillOpacity={fillOpacity} stroke={sel ? '#1e2a24' : stroke} strokeWidth={sel ? 3.5 : 2} />
            <text x={z.x + z.w / 2} y={z.y + z.h / 2 + 4} textAnchor="middle" fontSize={z.id === 'avgg' || z.id === 'avd' ? 10 : 12} fontWeight="700" fill="#1e2a24" pointerEvents="none">
              {SHORT[z.id] || z.label}{mark}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function SignaturePad({ onMark }: { onMark: (has: boolean) => void }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const drawing = React.useRef(false);
  const ink = React.useRef(0);
  const last = React.useRef<[number, number] | null>(null);
  const ctxRef = React.useRef<CanvasRenderingContext2D | null>(null);

  function ctx() {
    if (!ctxRef.current && ref.current) {
      const c = ref.current.getContext('2d');
      if (c) { c.lineWidth = 3; c.lineCap = 'round'; c.strokeStyle = '#1e2a24'; ctxRef.current = c; }
    }
    return ctxRef.current;
  }
  function pos(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    return [(e.clientX - r.left) * ref.current!.width / r.width, (e.clientY - r.top) * ref.current!.height / r.height];
  }
  return (
    <canvas
      ref={ref} width={640} height={260} aria-label="Cadre de signature client et agent — dessinez avec le doigt, la souris ou le stylet"
      className="min-h-[180px] w-full touch-none rounded-xl border-2 border-dashed border-line-strong bg-white"
      onPointerDown={e => { drawing.current = true; const c = ctx(); if (!c) return; const [x, y] = pos(e); last.current = [x, y]; c.beginPath(); c.moveTo(x, y); ref.current!.setPointerCapture(e.pointerId); }}
      onPointerMove={e => {
        if (!drawing.current) return; const c = ctx(); if (!c) return; const [x, y] = pos(e);
        if (last.current) ink.current += Math.hypot(x - last.current[0], y - last.current[1]);
        last.current = [x, y]; c.lineTo(x, y); c.stroke();
        onMark(ink.current > 150);
      }}
      onPointerUp={() => { drawing.current = false; last.current = null; }}
      onPointerCancel={() => { drawing.current = false; last.current = null; }}
    />
  );
}

function InspectionInner() {
  const store = useStore();
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const [contractId, setContractId] = React.useState(params.get('contract') || store.contracts[0]?.id || '');
  const [kind, setKind] = React.useState<Kind>(params.get('kind') === 'retour' ? 'retour' : 'remise');
  const [zoneIdx, setZoneIdx] = React.useState(0);

  const contract = store.contracts.find(c => c.id === contractId) ?? store.contracts[0];
  const vehicle = contract ? store.vehicles.find(v => v.id === contract.vehicleId) : undefined;
  const insp: Inspection | undefined = contract ? (store.inspections[contract.id]?.[kind] ?? emptyInsp()) : undefined;
  const remiseInsp = contract ? (store.inspections[contract.id]?.remise ?? emptyInsp()) : undefined;
  const diff = contract && remiseInsp && insp && kind === 'retour' ? newDamages(remiseInsp, insp) : [];

  const [signOpen, setSignOpen] = React.useState(false);
  const [sigStep, setSigStep] = React.useState<'client' | 'agent'>('client');
  const [sigMode, setSigMode] = React.useState<'draw' | 'type'>('draw');
  const [hasStrokes, setHasStrokes] = React.useState(false);
  const [typedName, setTypedName] = React.useState('');
  const [padKey, setPadKey] = React.useState(0);
  const [unlockOpen, setUnlockOpen] = React.useState(false);
  const [unlockReason, setUnlockReason] = React.useState('');
  const panelRef = React.useRef<HTMLElement>(null);

  if (!contract || !insp) {
    return (
      <Shell><div className="mx-auto max-w-[1180px] px-4 py-8">
        <p className="rounded-xl border border-dashed border-line-strong bg-card p-5">{store.contracts.length ? 'Créez d’abord un véhicule et un contrat depuis l’accueil.' : 'Chargement de l’état des lieux…'}</p>
      </div></Shell>
    );
  }

  const z = ZONES[zoneIdx];
  const zs = insp.zones[z.id];
  const done = assessedCount(insp);
  const vehDeadline = vehicle && kind === 'remise' ? vehicleBlock(vehicle) : null;
  const vehBlocked = vehDeadline ? `véhicule NE PAS LOUER — ${blockReason(vehDeadline)}` : null;
  const locked = !!insp.signedAt;
  const kmErr = kmError(insp);
  const typedValid = typedSignatureValid(typedName, sigStep === 'client' ? contract.client : undefined);
  const mark = sigMode === 'draw' ? hasStrokes : typedValid;
  const { blockers, ready } = signatureState(insp, { vehBlocked, mark });
  const blocked = blockers.length > 0;
  function selectZone(i: number) {
    setZoneIdx(i);
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      panelRef.current?.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
    }
  }

  const patch = (fn: (i: Inspection) => void) => store.updateInspection(contract.id, kind, i => { fn(i); return i; });

  function signerMeta() {
    const at = new Date().toISOString();
    const name = sigMode === 'type' && typedName.trim() ? typedName.trim() : `Signature tracée le ${at}`;
    return { name, at };
  }
  function confirmSignature() {
    if (!ready) return;
    if (sigStep === 'client') {
      const meta = signerMeta();
      patch(i => { i.signatures.client = true; i.signatureMeta = { ...i.signatureMeta, client: meta }; });
      setSigStep('agent'); setHasStrokes(false); setTypedName(''); setPadKey(k => k + 1);
    } else {
      const meta = signerMeta();
      patch(i => { i.signatures.agent = true; i.signatureMeta = { ...i.signatureMeta, agent: meta }; i.signedAt = meta.at; });
      setSignOpen(false);
    }
  }
  /** Closing the signature dialog unsigned clears the client mark (no orphan half-signature). */
  function closeSignDialog() {
    if (!insp || insp.signedAt) { setSignOpen(false); return; }
    if (insp.signatures.client) {
      patch(i => { i.signatures.client = false; if (i.signatureMeta) delete i.signatureMeta.client; });
    }
    setSignOpen(false);
  }
  function handleSignOpenChange(open: boolean) {
    if (open) setSignOpen(true); else closeSignDialog();
  }

  return (
    <Shell>
      <div className="mx-auto max-w-[1180px] px-4 py-5 sm:px-6 lg:px-10 lg:py-8">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 font-bold underline decoration-brand-amber decoration-2 underline-offset-4 focus-visible:outline-3 focus-visible:outline-brand-amber">
          <ArrowLeft aria-hidden className="size-4" /> Retour à aujourd’hui
        </Link>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-plate text-3xl font-semibold uppercase tracking-wide sm:text-4xl">État des lieux</h1>
            <p className="mt-1 text-[15px] text-ink-2">
              {vehicle && <span className="mr-2 inline-flex align-middle"><Plate immat={vehicle.immat} /></span>}
              {vehicle ? `${vehicle.marque} ${vehicle.modele} · ` : ''}client <strong className="text-ink">{contract.client}</strong>
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <div role="group" aria-label="Type d’état des lieux" className="inline-flex rounded-full border border-line-strong bg-card p-1">
              {(['remise', 'retour'] as Kind[]).map(k => (
                <button
                  key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setZoneIdx(0); }}
                  className={cn(
                    'min-h-11 rounded-full px-5 text-sm font-extrabold focus-visible:outline-3 focus-visible:outline-brand-amber',
                    kind === k ? 'bg-ink text-paper' : 'text-ink-2 hover:text-ink',
                  )}
                >
                  {k === 'remise' ? 'Remise' : 'Retour'}
                </button>
              ))}
            </div>
            <label className="text-[13px] font-bold text-ink-2">
              Contrat
              <select
                value={contract.id} onChange={e => { setContractId(e.target.value); setZoneIdx(0); }}
                className={cn(inputCls, 'bg-card text-ink')}
              >
                {store.contracts.map(c => {
                  const v = store.vehicles.find(x => x.id === c.vehicleId);
                  return <option key={c.id} value={c.id}>{c.client} — {v?.immat ?? '?'}</option>;
                })}
              </select>
            </label>
          </div>
        </div>

        {insp.signedAt && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-ok bg-[#eef6f0] px-4 py-3">
            <p className="flex items-center gap-2 font-bold">
              <ShieldCheck aria-hidden className="size-5 text-ok" />
              État des lieux {kind} signé le {fmtDateTime(insp.signedAt)} — client et agent. Enregistrement verrouillé.
            </p>
            <Button variant="outline" size="sm" onClick={() => setUnlockOpen(true)}>Débloquer pour re-signer</Button>
          </div>
        )}

        <Dialog open={unlockOpen} onOpenChange={setUnlockOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Débloquer l’état des lieux signé ?</DialogTitle>
              <DialogDescription>
                La signature actuelle du {insp.signedAt ? fmtDateTime(insp.signedAt) : ''} sera archivée dans
                l’historique (motif ci-dessous joint) puis annulée ; l’enregistrement redeviendra modifiable.
                Une nouvelle signature client puis agent sera exigée avant qu’il fasse à nouveau foi.
                Les zones, photos, km et carburant sont conservés et restent modifiables après déblocage.
                {insp.history?.length ? ` ${insp.history.length} déblocage(s) déjà archivé(s).` : ''}
              </DialogDescription>
            </DialogHeader>
            <div>
              <label htmlFor="unlock-reason" className="text-sm font-bold">Motif du déblocage *</label>
              <input
                id="unlock-reason" value={unlockReason} onChange={e => setUnlockReason(e.target.value)}
                placeholder="Ex. erreur de kilométrage relevée avec le client"
                className={inputCls}
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setUnlockOpen(false)}>Annuler, garder la signature</Button>
              <Button
                variant="danger" disabled={!unlockReason.trim()}
                onClick={() => {
                  const reason = unlockReason.trim();
                  const unlockedAt = new Date().toISOString();
                  patch(i => {
                    i.history = [...(i.history ?? []), {
                      signedAt: i.signedAt,
                      signatures: { ...i.signatures },
                      signatureMeta: i.signatureMeta ? structuredClone(i.signatureMeta) : undefined,
                      zones: structuredClone(i.zones),
                      km: i.km,
                      photos: ZONES.flatMap(z => i.zones[z.id]?.photos ?? []),
                      unlockedAt, reason,
                    }];
                    i.signatures = { client: false, agent: false };
                    i.signedAt = null;
                    i.signatureMeta = undefined;
                  });
                  setUnlockReason('');
                  setUnlockOpen(false);
                }}
              >
                Oui, archiver et débloquer
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {vehBlocked && (
          <p className="mt-4 flex items-center gap-2 rounded-xl border-2 border-stamp bg-[#fdf1ec] px-4 py-3 font-bold text-stamp" role="alert">
            <TriangleAlert aria-hidden className="size-5 shrink-0" />
            Véhicule NE PAS LOUER : {vehBlocked}. Constat possible ci-dessous, mais la signature de remise est bloquée tant que l’échéance n’est pas régularisée.
          </p>
        )}

        {kind === 'retour' && (
          <section aria-labelledby="diff-title" className="mt-4 rounded-2xl border-2 border-stamp bg-[#fdf1ec] p-4">
            <h2 id="diff-title" className="flex flex-wrap items-center gap-2 font-plate text-lg font-semibold uppercase tracking-wide text-stamp">
              <TriangleAlert aria-hidden className="size-5" /> Nouveaux dommages depuis la remise
            </h2>
            {diff.length ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 font-bold text-ink">
                {diff.map(d => <li key={d}>{d}</li>)}
              </ul>
            ) : (
              <p className="mt-1 font-semibold text-ink">Aucun nouveau dommage pour le moment — la comparaison se met à jour zone par zone.</p>
            )}
          </section>
        )}

        <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,420px)_1fr]">
          <section aria-labelledby="schema-title" className="rounded-2xl border border-line-strong bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 id="schema-title" className="font-plate text-lg font-semibold uppercase tracking-wide">Schéma — {ZONE_COUNT} zones</h2>
              <span className="text-sm font-bold text-ink-2" aria-live="polite">{done}/{ZONE_COUNT} zones évaluées</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={ZONE_COUNT} aria-label={`${done} zones évaluées sur ${ZONE_COUNT}`}>
              <div className="h-full bg-brand-amber transition-all" style={{ width: `${done / ZONE_COUNT * 100}%` }} />
            </div>
            <div className="mt-3">
              <CarDiagram insp={insp} current={zoneIdx} onSelect={selectZone} />
            </div>
            <p className="mt-2 text-center text-[13px] text-ink-2">Tabulez jusqu’à une zone, puis Entrée ou Espace. Chaque zone est aussi un bouton ci-dessous.</p>
            <ol className="mt-3 grid grid-cols-2 gap-1.5" aria-label="Liste des zones">
              {ZONES.map((zz, i) => {
                const s = insp.zones[zz.id];
                return (
                  <li key={zz.id}>
                    <button
                      type="button" aria-current={zoneIdx === i || undefined} onClick={() => selectZone(i)}
                      className={cn(
                        'flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-2.5 text-left text-[13px] font-bold focus-visible:outline-3 focus-visible:outline-brand-amber',
                        zoneIdx === i ? 'border-ink bg-ink text-paper' : 'border-line-strong bg-white hover:border-ink',
                      )}
                    >
                      <span>{i + 1}. {zz.label}</span>
                      <span aria-hidden>{s.status === 'bad' ? '⚠' : s.status === 'ok' ? '✓' : '·'}</span>
                      <span className="sr-only">({s.status === 'bad' ? 'dommage' : s.status === 'ok' ? 'RAS' : 'non évaluée'})</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>

          <section ref={panelRef} aria-labelledby="zone-title" className="scroll-mt-4 rounded-2xl border border-line-strong bg-card p-4 sm:p-5">
            <p className="text-[11px] font-bold uppercase tracking-widest text-ink-2">Zone {zoneIdx + 1} sur {ZONE_COUNT}</p>
            <h2 id="zone-title" className="mt-1 font-plate text-2xl font-semibold uppercase tracking-wide">{z.label}</h2>
            <p className="mt-1 max-w-[65ch] text-[15px] text-ink-2">{z.desc}</p>

            <div role="group" aria-label="État de la zone" className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button" aria-pressed={zs.status === 'ok'} disabled={locked}
                onClick={() => patch(i => { i.zones[z.id].status = 'ok'; i.zones[z.id].sev = null; })}
                className={cn(
                  'min-h-12 rounded-xl border-2 px-3 font-extrabold focus-visible:outline-3 focus-visible:outline-brand-amber',
                  zs.status === 'ok' ? 'border-ok bg-[#e6f2e9] text-ok' : 'border-line-strong bg-white hover:border-ok',
                )}
              >
                <Check aria-hidden className="mr-1 inline size-4" /> RAS
              </button>
              <button
                type="button" aria-pressed={zs.status === 'bad'} disabled={locked}
                onClick={() => patch(i => { i.zones[z.id].status = 'bad'; if (!i.zones[z.id].sev) i.zones[z.id].sev = 1 as Severity; })}
                className={cn(
                  'min-h-12 rounded-xl border-2 px-3 font-extrabold focus-visible:outline-3 focus-visible:outline-brand-amber',
                  zs.status === 'bad' ? 'border-stamp bg-[#fbe9e4] text-stamp' : 'border-line-strong bg-white hover:border-stamp',
                )}
              >
                <TriangleAlert aria-hidden className="mr-1 inline size-4" /> Dommage
              </button>
            </div>

            <div role="group" aria-label="Sévérité du dommage" className={cn('mt-3 flex flex-wrap gap-2', zs.status !== 'bad' && 'opacity-55')}>
              {([1, 2, 3] as Severity[]).map(sv => (
                <button
                  key={sv} type="button" aria-pressed={zs.status === 'bad' && zs.sev === sv} disabled={zs.status !== 'bad' || locked}
                  onClick={() => patch(i => { i.zones[z.id].status = 'bad'; i.zones[z.id].sev = sv; })}
                  className={cn(
                    'min-h-11 rounded-full border px-4 text-sm font-bold focus-visible:outline-3 focus-visible:outline-brand-amber disabled:cursor-not-allowed',
                    zs.status === 'bad' && zs.sev === sv ? 'border-ink bg-ink text-paper' : 'border-line-strong bg-white hover:border-ink',
                  )}
                >
                  {SEV_LABEL[sv]}
                </button>
              ))}
              {zs.status !== 'bad' && <p className="w-full text-[13px] text-ink-2">Choisissez « Dommage » pour activer la sévérité.</p>}
            </div>

            <div className="mt-5">
              <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-widest text-ink-2"><Camera aria-hidden className="size-4" /> Photos de la zone</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-ink px-4 text-sm font-bold text-paper hover:bg-ink-2 focus-within:outline-3 focus-within:outline-brand-amber">
                  <Camera aria-hidden className="size-4" /> Prendre / joindre une photo
                  <input
                    type="file" accept="image/*" capture="environment" className="sr-only" disabled={locked}
                    aria-label="Choisir une photo réelle pour cette zone"
                    onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const photo = await photoFromFile(f); patch(i => { i.zones[z.id].photos.push(photo); }); }}
                  />
                </label>
              </div>
              {zs.photos.length > 0 ? (
                <ul className="mt-2 space-y-1 text-sm text-ink-2">
                  {zs.photos.map((p, i) => (
                    <li key={i} className="flex flex-wrap items-center gap-2">
                      {p.dataUrl && (
                        // eslint-disable-next-line @next/next/no-img-element -- user photo stored as dataUrl
                        <img src={p.dataUrl} alt={`Photo ${p.label}`} className="size-16 rounded-lg border border-line-strong object-cover" />
                      )}
                      <span>📷 {p.label} — ajoutée le {fmtDateTime(p.ts)}</span>
                      {!locked && (
                        <button
                          type="button" aria-label={`Retirer la photo ${p.label}`}
                          onClick={() => patch(ins => { ins.zones[z.id].photos.splice(i, 1); })}
                          className="inline-flex min-h-9 items-center gap-1 rounded-md border border-line-strong bg-white px-2 text-[13px] font-bold hover:border-stamp hover:text-stamp focus-visible:outline-3 focus-visible:outline-brand-amber"
                        >
                          <X aria-hidden className="size-3.5" /> Retirer
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-sm text-ink-2">Aucune photo sur cette zone.</p>}
            </div>

            <div className="mt-5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="insp-km" className="text-sm font-bold">Kilométrage</label>
                  <input id="insp-km" inputMode="numeric" disabled={locked} value={insp.km} onChange={e => patch(i => { i.km = e.target.value; })}
                    aria-invalid={!!kmErr} aria-describedby={kmErr ? 'km-err' : undefined}
                    placeholder="ex. 45210" className={`${inputCls} tabular-nums`} />
                  {kmErr && <p id="km-err" role="alert" className="mt-1 text-[13px] font-bold text-stamp">{kmErr} — sans espaces ni lettres.</p>}
                </div>
                <div>
                  <label htmlFor="insp-fuel" className="text-sm font-bold">Carburant</label>
                  <input id="insp-fuel" disabled={locked} value={insp.fuel} onChange={e => patch(i => { i.fuel = e.target.value; })}
                    placeholder="ex. 3/4" className={inputCls} />
                </div>
              </div>
              <p className="mt-1.5 text-[13px] text-ink-2">Kilométrage et carburant : une seule fois pour tout l’état des lieux, requis avant signature.</p>
            </div>

            <div className="mt-6 flex gap-2">
              <Button variant="outline" className="flex-1" disabled={zoneIdx === 0} onClick={() => setZoneIdx(i => Math.max(0, i - 1))}>
                <ArrowLeft aria-hidden /> Précédent
              </Button>
              <Button variant="primary" className="flex-1" disabled={zoneIdx === ZONE_COUNT - 1} onClick={() => setZoneIdx(i => Math.min(ZONE_COUNT - 1, i + 1))}>
                Zone suivante <ArrowRight aria-hidden />
              </Button>
            </div>

            <div className="mt-4 border-t border-line pt-4">
              {blocked && (
                <p className="mb-3 flex items-start gap-2 rounded-lg bg-[#fdf1ec] px-3 py-2 text-sm font-bold text-stamp" role="note">
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                  Signature bloquée — manque : {blockers.join(' · ')}.
                </p>
              )}
              <Button
                variant="amber" className="w-full" disabled={locked}
                onClick={() => { setSigStep('client'); setHasStrokes(false); setTypedName(''); setPadKey(k => k + 1); setSignOpen(true); }}
              >
                <PenLine aria-hidden /> {locked ? 'État des lieux signé et verrouillé' : blocked ? `Relire l’état des lieux (${done}/${ZONE_COUNT}) — signature bloquée` : `Relire puis signer l’état des lieux (${done}/${ZONE_COUNT})`}
              </Button>
            </div>
          </section>
        </div>
      </div>

      <Dialog open={signOpen} onOpenChange={handleSignOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Récapitulatif avant signature</DialogTitle>
            <DialogDescription>
              {kind === 'remise' ? 'Remise' : 'Retour'} — {contract.client}
              {vehicle ? ` · ${vehicle.immat} ${vehicle.marque} ${vehicle.modele}` : ''}. Vérifiez, puis signez.
            </DialogDescription>
          </DialogHeader>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-paper p-3 text-sm">
            <div><dt className="font-bold text-ink-2">Kilométrage</dt><dd className="tabular-nums">{insp.km || '—'}</dd></div>
            <div><dt className="font-bold text-ink-2">Carburant</dt><dd>{insp.fuel || '—'}</dd></div>
            <div><dt className="font-bold text-ink-2">Photos</dt><dd className="tabular-nums">{photoCount(insp)}</dd></div>
            <div><dt className="font-bold text-ink-2">Zones évaluées</dt><dd className="tabular-nums">{done}/{ZONE_COUNT}</dd></div>
          </dl>

          <ul className="space-y-1 text-sm" aria-label="Détail par zone">
            {ZONES.map(zz => {
              const s = insp.zones[zz.id];
              return (
                <li key={zz.id} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-white px-3 py-1.5">
                  <span className="font-bold">{zz.label}</span>
                  <span className={s.status === 'bad' ? 'font-bold text-stamp' : s.status === 'ok' ? 'font-bold text-ok' : 'font-bold text-ink-2'}>
                    {s.status === 'bad' ? `Dommage — ${s.sev ? SEV_LABEL[s.sev] : 'sévérité à préciser'}` : s.status === 'ok' ? 'RAS ✓' : 'Non évaluée'}
                    {s.photos.length ? ` · ${s.photos.length} photo(s)` : ''}
                  </span>
                </li>
              );
            })}
          </ul>

          {blocked ? (
            <p className="flex items-start gap-2 rounded-xl border border-stamp bg-[#fdf1ec] px-3 py-2.5 font-bold text-stamp" role="alert">
              <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
              Signature impossible — manque : {blockers.join(' · ')}. Fermez cette fenêtre, complétez, puis rouvrez la signature.
            </p>
          ) : (
            <>
              <p className="font-plate text-base font-semibold uppercase tracking-wide">
                {sigStep === 'client' ? `Signature du client — ${contract.client}` : 'Signature de l’agent'}
              </p>
              <div role="group" aria-label="Moyen de signer" className="inline-flex rounded-full border border-line-strong bg-white p-1">
                <button type="button" aria-pressed={sigMode === 'draw'} onClick={() => { setSigMode('draw'); setTypedName(''); }}
                  className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-extrabold focus-visible:outline-3 focus-visible:outline-brand-amber', sigMode === 'draw' ? 'bg-ink text-paper' : 'text-ink-2')}>
                  <PenLine aria-hidden className="size-4" /> Crayon
                </button>
                <button type="button" aria-pressed={sigMode === 'type'} onClick={() => { setSigMode('type'); setHasStrokes(false); setPadKey(k => k + 1); }}
                  className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-extrabold focus-visible:outline-3 focus-visible:outline-brand-amber', sigMode === 'type' ? 'bg-ink text-paper' : 'text-ink-2')}>
                  <Type aria-hidden className="size-4" /> Taper mon nom
                </button>
              </div>

              {sigMode === 'draw' ? (
                <div>
                  <SignaturePad key={padKey} onMark={setHasStrokes} />
                  <p className="mt-1 text-[13px] text-ink-2">{hasStrokes ? 'Signature détectée ✓' : 'Dessinez dans le cadre — un simple point ne suffit pas, signez vraiment.'}</p>
                </div>
              ) : (
                <div>
                  <label htmlFor="sig-typed" className="text-sm font-bold">Nom tapé au clavier (alternative sans pointeur)</label>
                  <input id="sig-typed" value={typedName} onChange={e => setTypedName(e.target.value)} autoComplete="name"
                    placeholder={sigStep === 'client' ? contract.client : 'Votre nom'}
                    className="mt-1 min-h-12 w-full rounded-lg border border-line-strong bg-white px-3 font-plate text-lg tracking-wide" />
                  {typedName && !typedValid && (
                    <p className="mt-1 text-[13px] font-bold text-stamp" role="alert">
                      {sigStep === 'client'
                        ? `Le nom tapé doit contenir le nom du client (« ${contract.client.split(/\s+/).pop()} »), comme sur le contrat.`
                        : 'Au moins 3 caractères pour cette signature.'}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2">
                {sigStep === 'agent' && (
                  <Button variant="ghost" onClick={() => { patch(i => { i.signatures.client = false; }); setSigStep('client'); setHasStrokes(false); setTypedName(''); setPadKey(k => k + 1); }}>
                    <ArrowLeft aria-hidden /> Revenir à la signature client
                  </Button>
                )}
                <Button variant="ghost" onClick={() => { setHasStrokes(false); setTypedName(''); setPadKey(k => k + 1); }}>
                  <Eraser aria-hidden /> Effacer
                </Button>
                <Button variant="outline" onClick={closeSignDialog}><X aria-hidden /> Annuler</Button>
                <Button variant="primary" disabled={!ready} onClick={confirmSignature}>
                  <Check aria-hidden /> {sigStep === 'client' ? 'Valider la signature client' : 'Signaler et terminer'}
                </Button>
              </div>
              {!mark && <p className="text-[13px] font-semibold text-ink-2">Le bouton de validation s’active dès qu’une signature est visible (tracé ou nom tapé).</p>}
            </>
          )}
        </DialogContent>
      </Dialog>
    </Shell>
  );
}

export default function InspectionPage() {
  return <InspectionInner />;
}
