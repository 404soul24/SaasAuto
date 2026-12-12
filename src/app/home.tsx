'use client';
import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Camera, Check, ChevronRight, CircleAlert, KeyRound, ShieldCheck, TriangleAlert } from 'lucide-react';
import { Plate, Shell } from '@/components/shell';
import { Button } from '@/components/ui/button';
import { useStore } from '@/lib/store';
import {
  ECH_LABEL, activeContract, blockReason, contractsToday, deadlinesOf, financeTotals, fmtDate, fmtMoney, isAllClear, isoLocal, isoPlus, uid, vehicleBlock,
  type Contract, type Vehicle,
} from '@/lib/domain';
import { cn, inputCls } from '@/lib/utils';

function Stamp({ children, tone = 'stamp' }: { children: React.ReactNode; tone?: 'stamp' | 'ok' | 'amber' }) {
  return (
    <span
      className={cn(
        'inline-block -rotate-2 rounded border-[2.5px] px-2 py-0.5 font-plate text-[13px] font-semibold uppercase tracking-widest',
        tone === 'stamp' && 'border-stamp text-stamp',
        tone === 'ok' && 'border-ok text-ok',
        tone === 'amber' && 'border-[#8a6108] text-[#8a6108]',
      )}
    >
      {children}
    </span>
  );
}

function JobCard({ contract, vehicle, kind }: { contract: Contract; vehicle?: Vehicle; kind: 'remise' | 'retour' }) {
  const router = useRouter();
  const isRemise = kind === 'remise';
  const blocked = isRemise && vehicle ? vehicleBlock(vehicle) ?? undefined : undefined;
  return (
    <article className="rounded-xl border border-line-strong bg-card p-4 shadow-[0_1px_0_#1e2a2414]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-ink-2">
            {isRemise ? 'Remise à préparer' : 'Retour attendu'}
          </p>
          <h3 className="mt-1 text-lg font-extrabold leading-tight">{contract.client}</h3>
          <p className="text-sm text-ink-2">
            {vehicle ? `${vehicle.marque} ${vehicle.modele}` : ''} · {fmtDate(contract.debut)} → {fmtDate(contract.fin)} · {fmtMoney(contract.prix)}
          </p>
        </div>
        {vehicle && <Plate immat={vehicle.immat} className="shrink-0" />}
      </div>
      {blocked ? (
        <div className="mt-4">
          <Button variant="danger" disabled aria-describedby={`job-block-${contract.id}`}>
            <TriangleAlert aria-hidden /> Remise bloquée — ne pas louer
          </Button>
          <p id={`job-block-${contract.id}`} className="mt-2 text-sm font-bold text-stamp" role="note">
            {blockReason(blocked)}. Régularisez avant toute remise ;
            l’inspection reste consultable pour constat, mais la signature de remise est bloquée.
          </p>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button variant="amber" onClick={() => router.push(`/inspection?contract=${contract.id}&kind=${kind}`)}>
            <KeyRound aria-hidden /> {isRemise ? 'Démarrer la remise' : 'Inspecter le retour'} <ArrowRight aria-hidden />
          </Button>
          <span className="text-[13px] font-semibold text-ink-2">
            {isRemise ? 'État des lieux à signer au départ' : 'Différence avec la remise affichée'}
          </span>
        </div>
      )}
    </article>
  );
}

function HomeInner() {
  const store = useStore();
  const { vehicles, contracts, finances } = store;
  const { overdue, upcoming } = deadlinesOf(vehicles);
  const clear = isAllClear(vehicles);
  const today = isoLocal(new Date());
  const { remises: remisesToday, retours: retoursToday } = contractsToday(contracts, today);
  const vehById = new Map(vehicles.map(v => [v.id, v]));
  const totals = vehicles.map(v => financeTotals(finances, v.id));
  const grand = totals.reduce((a, t) => ({ rev: a.rev + t.rev, dep: a.dep + t.dep, net: a.net + t.net }), { rev: 0, dep: 0, net: 0 });

  const [vehForm, setVehForm] = React.useState({ immat: '', marque: '', modele: '', annee: '', technique: '', assurance: '', vignette: '', vidange: '' });
  const [vehError, setVehError] = React.useState('');
  const [vehOk, setVehOk] = React.useState('');
  const [ctrClient, setCtrClient] = React.useState('');
  const [ctrVehicleSel, setCtrVehicleSel] = React.useState('');
  const ctrVehicle = ctrVehicleSel || vehicles.find(v => !vehicleBlock(v))?.id || vehicles[0]?.id || '';
  const [ctrDebut, setCtrDebut] = React.useState('');
  const [ctrFin, setCtrFin] = React.useState('');
  const [ctrPrix, setCtrPrix] = React.useState('');
  const [ctrError, setCtrError] = React.useState('');
  const [finVehicleSel, setFinVehicleSel] = React.useState('');
  const finVehicle = finVehicleSel || vehicles[0]?.id || '';
  const [finType, setFinType] = React.useState<'revenu' | 'depense'>('revenu');
  const [finLabel, setFinLabel] = React.useState('');
  const [finAmount, setFinAmount] = React.useState('');
  const [finDate, setFinDate] = React.useState('');
  const [finError, setFinError] = React.useState('');
  const [ctrOk, setCtrOk] = React.useState('');
  const [finOk, setFinOk] = React.useState('');
  const [regDates, setRegDates] = React.useState<Record<string, string>>({});
  const [regErrors, setRegErrors] = React.useState<Record<string, string>>({});

  function createVehicle(e: React.FormEvent) {
    e.preventDefault();
    const immat = vehForm.immat.trim().toUpperCase();
    if (!immat) { setVehError('Immatriculation requise — elle identifie le véhicule partout dans l’agence.'); return; }
    if (vehicles.some(v => v.immat.toUpperCase() === immat)) {
      setVehError(`Un véhicule « ${immat} » existe déjà dans la flotte.`);
      return;
    }
    const anneeNum = vehForm.annee ? Number(vehForm.annee) : null;
    const maxYear = new Date().getFullYear() + 1;
    if (anneeNum !== null && (!Number.isFinite(anneeNum) || anneeNum < 1900 || anneeNum > maxYear)) {
      setVehError(`Année invalide — entre 1900 et ${maxYear}.`);
      return;
    }
    setVehError('');
    store.addVehicle({
      id: uid('veh'), immat,
      marque: vehForm.marque.trim() || 'Marque à compléter',
      modele: vehForm.modele.trim(),
      annee: anneeNum !== null ? anneeNum : '',
      echeances: {
        technique: vehForm.technique, assurance: vehForm.assurance,
        vignette: vehForm.vignette, vidange: vehForm.vidange,
      },
    });
    setVehForm({ immat: '', marque: '', modele: '', annee: '', technique: '', assurance: '', vignette: '', vidange: '' });
    setVehOk(`Véhicule ${immat} ajouté à la flotte.`);
  }

  function createContract(e: React.FormEvent) {
    e.preventDefault();
    const debut = ctrDebut || isoPlus(0);
    const fin = ctrFin || isoPlus(7);
    if (!ctrClient.trim()) { setCtrError('Nom du client requis pour ouvrir le contrat.'); return; }
    if (!ctrVehicle) { setCtrError('Choisissez le véhicule du contrat.'); return; }
    const veh = vehicles.find(v => v.id === ctrVehicle);
    const blk = veh ? vehicleBlock(veh) : null;
    if (blk) { setCtrError(`Véhicule bloqué — ${blockReason(blk)}. Régularisez avant de créer le contrat.`); return; }
    if (fin < debut) { setCtrError('La fin du contrat est avant le début — corrigez les dates.'); return; }
    const prix = ctrPrix.trim() === '' ? 0 : Number(ctrPrix);
    if (!Number.isFinite(prix) || prix < 0) { setCtrError('Prix invalide — nombre fini, supérieur ou égal à zéro.'); return; }
    setCtrError('');
    store.addContract({
      id: uid('ctr'), vehicleId: ctrVehicle, client: ctrClient.trim(),
      debut, fin, prix,
    });
    setCtrOk(`Contrat créé pour ${ctrClient.trim()} — il apparaîtra dans « Aujourd’hui » aux dates choisies.`);
    setCtrClient(''); setCtrDebut(''); setCtrFin(''); setCtrPrix('');
  }

  function addFinance(e: React.FormEvent) {
    e.preventDefault();
    const amount = parseFloat(finAmount);
    if (!finVehicle) { setFinError('Choisissez le véhicule.'); return; }
    if (!Number.isFinite(amount) || amount <= 0) { setFinError('Montant requis et supérieur à zéro.'); return; }
    setFinError('');
    store.addFinance({
      id: uid('fin'), vehicleId: finVehicle, type: finType,
      label: finLabel.trim() || (finType === 'revenu' ? 'Revenu' : 'Dépense'),
      amount, date: finDate || isoPlus(0),
    });
    setFinOk(`${finType === 'revenu' ? 'Revenu' : 'Dépense'} de ${fmtMoney(amount)} ajouté — le net ci-dessus est à jour.`);
    setFinLabel(''); setFinAmount(''); setFinDate('');
  }

  return (
    <Shell>
      <div className="mx-auto max-w-[1180px] px-4 py-5 sm:px-6 lg:px-10 lg:py-8">
        <div className="grid items-center gap-5 lg:grid-cols-[1fr_360px]">
          <div>
            <h1 className="font-plate text-3xl font-semibold uppercase tracking-wide sm:text-4xl">
              Aujourd’hui au comptoir
            </h1>
            <p className="mt-1 max-w-[62ch] text-[15px] text-ink-2">
              Échéances dépassées d’abord, puis remises et retours du jour. Le reste de la flotte suit dessous.
            </p>
          </div>
          <figure className="overflow-hidden rounded-2xl border border-line-strong shadow-sm">
            <Image
              src="/assets/forecourt.jpg"
              alt="La cour de l’agence : rangée de véhicules en places numérotées, remise de clés au client"
              width={2400} height={1350}
              className="aspect-[16/9] w-full object-cover lg:aspect-auto lg:h-[168px]"
              priority
            />
          </figure>
        </div>

        <section id="echeances" aria-labelledby="echeances-title" className="mt-7">
          <h2 id="echeances-title" className="sr-only">Échéances</h2>

          {overdue.length > 0 && (
            <div className="rounded-2xl border-2 border-stamp bg-[#fdf1ec] p-4 sm:p-5" role="group" aria-label="Échéances dépassées, à traiter en premier">
              <div className="flex flex-wrap items-center gap-3">
                <Stamp>Dépassé — à traiter</Stamp>
                <p className="font-plate text-lg font-semibold uppercase tracking-wide text-stamp">
                  {overdue.length} échéance{overdue.length > 1 ? 's' : ''} dépassée{overdue.length > 1 ? 's' : ''}
                </p>
                <p className="text-sm font-semibold text-ink">À traiter avant les remises du jour — touchez une ligne pour voir le véhicule.</p>
              </div>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {overdue.map((d, i) => (
                  <li key={d.vehicleId + d.kind}>
                    <a href={`#veh-${d.vehicleId}`} className="flex items-center justify-between gap-3 rounded-lg bg-card px-3 py-2.5 ring-1 ring-stamp/40 focus-visible:outline-3 focus-visible:outline-brand-amber">
                      <span className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="font-plate text-[11px] font-semibold text-stamp">{String(i + 1).padStart(2, '0')}</span>
                        <Plate immat={d.immat} />
                        <span className="font-bold">{d.label}</span>
                      </span>
                      <span className="shrink-0 text-right text-[13px] font-semibold text-stamp">
                        dépassée depuis {-d.days} j<br />
                        <span className="font-normal text-ink-2">le {fmtDate(d.date)}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {upcoming.length > 0 && (
            <div className={cn('rounded-2xl border border-line-strong bg-card p-4 sm:p-5', overdue.length > 0 && 'mt-3')} aria-label="Échéances à venir sous 30 jours">
              <div className="flex flex-wrap items-center gap-3">
                <Stamp tone="amber">À venir ≤ 30 j</Stamp>
                <p className="text-sm font-semibold text-ink-2">Par ordre d’échéance, la plus proche d’abord.</p>
              </div>
              <ul className="mt-3 divide-y divide-line">
                {upcoming.map(d => (
                  <li key={d.vehicleId + d.kind}>
                    <a href={`#veh-${d.vehicleId}`} className="flex items-center gap-2 rounded-lg py-2.5 focus-visible:outline-3 focus-visible:outline-brand-amber">
                      <span className="flex min-w-0 items-center gap-2">
                        <Plate immat={d.immat} />
                        <span className="font-bold">{d.label}</span>
                        <span className="hidden text-sm text-ink-2 min-[480px]:inline">le {fmtDate(d.date)}</span>
                      </span>
                      <span className="ml-auto shrink-0 font-plate font-semibold tracking-wide text-[#8a6108]">J-{d.days}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {clear && (
            <div className="flex items-center gap-3 rounded-2xl border border-ok bg-[#eef6f0] p-4" aria-label="Aucune échéance en alerte">
              <ShieldCheck aria-hidden className="size-6 shrink-0 text-ok" />
              <p className="font-bold">Aucune échéance dépassée ni à venir sous 30 jours.</p>
            </div>
          )}
        </section>

        <section aria-labelledby="aujourdhui-title" className="mt-9">
          <div className="flex items-center justify-between gap-3">
            <h2 id="aujourdhui-title" className="font-plate text-2xl font-semibold uppercase tracking-wide">Aujourd’hui — remises &amp; retours</h2>
            <Stamp tone="amber">{fmtDate(today)}</Stamp>
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-widest text-ink-2">
                <KeyRound aria-hidden className="size-4 text-brand-amber-strong" /> Remises du jour ({remisesToday.length})
              </h3>
              <div className="mt-2 grid gap-3">
                {remisesToday.map(c => <JobCard key={c.id} contract={c} vehicle={vehById.get(c.vehicleId)} kind="remise" />)}
                {remisesToday.length === 0 && <p className="rounded-xl border border-dashed border-line-strong bg-card p-4 text-sm text-ink-2">Aucune remise prévue aujourd’hui.</p>}
              </div>
            </div>
            <div>
              <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-widest text-ink-2">
                <Camera aria-hidden className="size-4 text-brand-amber-strong" /> Retours du jour ({retoursToday.length})
              </h3>
              <div className="mt-2 grid gap-3">
                {retoursToday.map(c => <JobCard key={c.id} contract={c} vehicle={vehById.get(c.vehicleId)} kind="retour" />)}
                {retoursToday.length === 0 && <p className="rounded-xl border border-dashed border-line-strong bg-card p-4 text-sm text-ink-2">Aucun retour prévu aujourd’hui.</p>}
              </div>
            </div>
          </div>
        </section>

        <section id="flotte" aria-labelledby="flotte-title" className="mt-9">
          <h2 id="flotte-title" className="font-plate text-2xl font-semibold uppercase tracking-wide">Flotte — en location / disponibles</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {vehicles.map(v => {
              const active = activeContract(contracts, v.id, today);
              const dl = deadlinesOf([v]);
              const next = dl.overdue[0] ?? dl.upcoming[0];
              const blockedOut = dl.overdue.length > 0;
              const photo = v.photo;
              const regKey = next ? `${v.id}:${next.kind}` : '';
              return (
                <li key={v.id} id={`veh-${v.id}`} className="scroll-mt-24 overflow-hidden rounded-xl border border-line-strong bg-card">
                  {photo && (
                    <Image src={photo} alt={`${v.marque} ${v.modele} de location`} width={1200} height={800} loading="eager" className="aspect-[3/2] w-full object-cover" />
                  )}
                  <div className="p-4 pt-3">
                  <div className="flex items-start justify-between gap-2">
                    <Plate immat={v.immat} />
                    {blockedOut
                      ? <Stamp tone="stamp">Ne pas louer</Stamp>
                      : active ? <Stamp tone="amber">En location</Stamp> : <Stamp tone="ok">Disponible</Stamp>}
                  </div>
                  <p className="mt-2 font-bold">{v.marque} {v.modele} <span className="font-normal text-ink-2">· {v.annee}</span></p>
                  <p className="text-sm text-ink-2">
                    {active ? `Client : ${active.client} — retour le ${fmtDate(active.fin)}` : 'Aucun contrat en cours'}
                  </p>
                  <ul className="mt-2 space-y-0.5 text-[13px]" aria-label={`Échéances de ${v.immat}`}>
                    {(Object.keys(ECH_LABEL) as (keyof typeof ECH_LABEL)[]).map(k => {
                      const date = v.echeances?.[k]; const isOver = dl.overdue.some(d => d.kind === k);
                      return (
                        <li key={k} className={cn('flex items-center gap-1.5', isOver ? 'font-bold text-stamp' : 'text-ink-2')}>
                          {isOver && <CircleAlert aria-hidden className="size-3.5 shrink-0" />}
                          <span>{ECH_LABEL[k]} : {date ? fmtDate(date) : 'non renseignée'}</span>
                        </li>
                      );
                    })}
                  </ul>
                  {next?.overdue && (
                    <form
                      className="mt-2 flex flex-wrap items-end gap-2"
                      onSubmit={e => {
                        e.preventDefault();
                        const iso = regDates[regKey];
                        if (!iso) return;
                        if (iso < today) {
                          setRegErrors(r => ({ ...r, [regKey]: 'Date passée refusée — choisissez une date d’aujourd’hui ou future.' }));
                          return;
                        }
                        setRegErrors(r => ({ ...r, [regKey]: '' }));
                        store.setVehicleEcheance(v.id, next.kind, iso);
                      }}
                    >
                      <div>
                        <label className="block text-[13px] font-bold" htmlFor={`reg-${v.id}`}>Nouvelle date — {next.label}</label>
                        <input
                          id={`reg-${v.id}`} type="date" value={regDates[regKey] || ''}
                          onChange={e => { setRegDates(r => ({ ...r, [regKey]: e.target.value })); setRegErrors(r => ({ ...r, [regKey]: '' })); }}
                          aria-invalid={!!regErrors[regKey]} aria-describedby={regErrors[regKey] ? `reg-err-${v.id}` : undefined}
                          className="mt-1 min-h-11 rounded-lg border border-line-strong bg-white px-2"
                        />
                        {regErrors[regKey] && <p id={`reg-err-${v.id}`} role="alert" className="mt-1 text-[13px] font-bold text-stamp">{regErrors[regKey]}</p>}
                      </div>
                      <Button type="submit" variant="outline" size="sm" disabled={!regDates[regKey]}>Régulariser</Button>
                    </form>
                  )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section id="rentabilite" aria-labelledby="rent-title" className="mt-9">
          <h2 id="rent-title" className="font-plate text-2xl font-semibold uppercase tracking-wide">Rentabilité nette par véhicule</h2>
          <div className="relative mt-3">
            <div className="overflow-x-auto rounded-xl border border-line-strong bg-card focus-visible:outline-3 focus-visible:outline-brand-amber" tabIndex={0} role="region" aria-label="Tableau de rentabilité — faites défiler horizontalement pour voir la colonne Net">
            <table className="w-full min-w-[520px] text-[13px] sm:text-sm">
              <caption className="sr-only">Revenus, dépenses et résultat net par véhicule</caption>
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-widest text-ink-2">
                  <th scope="col" className="px-4 py-3">Véhicule</th>
                  <th scope="col" className="px-4 py-3 text-right">Revenus</th>
                  <th scope="col" className="px-4 py-3 text-right">Dépenses</th>
                  <th scope="col" className="px-4 py-3 text-right">Net</th>
                </tr>
              </thead>
              <tbody>
                {vehicles.map((v, i) => {
                  const t = totals[i];
                  return (
                    <tr key={v.id} className="border-b border-line last:border-0">
                      <th scope="row" className="px-4 py-3 text-left font-bold"><span className="whitespace-nowrap font-plate tracking-wide">{v.immat}</span><span className="block font-normal text-ink-2">{v.marque} {v.modele}</span></th>
                      <td className="px-4 py-3 text-right tabular-nums">{fmtMoney(t.rev)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{fmtMoney(t.dep)}</td>
                      <td className="px-4 py-3 text-right font-extrabold tabular-nums">{fmtMoney(t.net)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-line-strong bg-paper font-extrabold">
                  <th scope="row" className="px-4 py-3 text-left">Total net</th>
                  <td className="px-4 py-3 text-right tabular-nums">{fmtMoney(grand.rev)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{fmtMoney(grand.dep)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{fmtMoney(grand.net)}</td>
                </tr>
              </tfoot>
            </table>
            </div>
            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 rounded-r-xl bg-gradient-to-l from-paper/90 to-transparent sm:hidden" />
          </div>
          <p className="mt-1.5 text-[13px] text-ink-2 sm:hidden">Tableau défilant : glissez pour voir la colonne Net →</p>
          <form onSubmit={addFinance} noValidate className="mt-4 rounded-xl border border-line-strong bg-card p-4">
            <h3 className="font-plate text-lg font-semibold uppercase tracking-wide">Ajouter un revenu / une dépense</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="block text-sm font-bold" htmlFor="fin-vehicle">Véhicule</label>
                <select id="fin-vehicle" value={finVehicle} onChange={e => setFinVehicleSel(e.target.value)} className={inputCls}>
                  {vehicles.map(v => <option key={v.id} value={v.id}>{v.immat} — {v.marque} {v.modele}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold" htmlFor="fin-type">Type</label>
                <select id="fin-type" value={finType} onChange={e => setFinType(e.target.value as 'revenu' | 'depense')} className={inputCls}>
                  <option value="revenu">Revenu</option>
                  <option value="depense">Dépense</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold" htmlFor="fin-label">Libellé</label>
                <input id="fin-label" value={finLabel} onChange={e => setFinLabel(e.target.value)} placeholder="Location, carburant…" className={inputCls} />
              </div>
              <div>
                <label className="block text-sm font-bold" htmlFor="fin-amount">Montant (€) *</label>
                <input id="fin-amount" type="number" min="0" step="0.01" value={finAmount} onChange={e => setFinAmount(e.target.value)} placeholder="250" aria-invalid={!!finError} aria-describedby={finError ? 'fin-err' : undefined} className={inputCls} />
              </div>
              <div>
                <label className="block text-sm font-bold" htmlFor="fin-date">Date</label>
                <input id="fin-date" type="date" value={finDate} onChange={e => setFinDate(e.target.value)} className={inputCls} />
              </div>
            </div>
            {finError && <p id="fin-err" role="alert" className="mt-2 flex items-center gap-1 text-sm font-bold text-stamp"><TriangleAlert aria-hidden className="size-4" />{finError}</p>}
            {finOk && <p className="mt-2 flex items-center gap-1 text-sm font-bold text-ok" role="status"><Check aria-hidden className="size-4" />{finOk}</p>}
            <Button type="submit" variant="primary" className="mt-3">Ajouter l’écriture</Button>
          </form>
        </section>

        <details className="group mt-9 rounded-xl border border-line-strong bg-card">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 font-bold focus-visible:outline-3 focus-visible:outline-brand-amber [&::-webkit-details-marker]:hidden">
            <span>Créer un véhicule ou un contrat <span className="font-normal text-ink-2">(rare au comptoir — à la fin, à la demande)</span></span>
            <ChevronRight aria-hidden className="size-5 transition-transform group-open:rotate-90" />
          </summary>
          <div className="grid gap-6 border-t border-line p-4 sm:grid-cols-2">
            <form onSubmit={createVehicle} noValidate>
              <h3 className="font-plate text-lg font-semibold uppercase tracking-wide">Nouveau véhicule</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-bold" htmlFor="nv-immat">Immatriculation *</label>
                  <input
                    id="nv-immat" value={vehForm.immat} onChange={e => setVehForm(f => ({ ...f, immat: e.target.value }))}
                    placeholder="AA-123-AA" aria-invalid={!!vehError} aria-describedby={vehError ? 'nv-err' : undefined}
                    className={`${inputCls} uppercase`}
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold" htmlFor="nv-marque">Marque</label>
                  <input id="nv-marque" value={vehForm.marque} onChange={e => setVehForm(f => ({ ...f, marque: e.target.value }))} placeholder="Peugeot" className={inputCls} />
                </div>
                <div>
                  <label className="block text-sm font-bold" htmlFor="nv-modele">Modèle</label>
                  <input id="nv-modele" value={vehForm.modele} onChange={e => setVehForm(f => ({ ...f, modele: e.target.value }))} placeholder="208" className={inputCls} />
                </div>
                <div>
                  <label className="block text-sm font-bold" htmlFor="nv-annee">Année</label>
                  <input id="nv-annee" type="number" min="1990" max="2100" value={vehForm.annee} onChange={e => setVehForm(f => ({ ...f, annee: e.target.value }))} placeholder="2023" className={inputCls} />
                </div>
                {([['technique', 'Visite technique'], ['assurance', 'Assurance'], ['vignette', 'Vignette'], ['vidange', 'Vidange']] as const).map(([k, label]) => (
                  <div key={k}>
                    <label className="block text-sm font-bold" htmlFor={`nv-${k}`}>{label}</label>
                    <input id={`nv-${k}`} type="date" value={vehForm[k]} onChange={e => setVehForm(f => ({ ...f, [k]: e.target.value }))} className={inputCls} />
                  </div>
                ))}
              </div>
              <p className="mt-1 text-[13px] text-ink-2">Échéance vide = non renseignée (aucune alerte tant qu’elle n’est pas saisie).</p>
              {vehError && <p id="nv-err" role="alert" className="mt-2 flex items-center gap-1 text-sm font-bold text-stamp"><TriangleAlert aria-hidden className="size-4" />{vehError}</p>}
              {vehOk && <p className="mt-2 flex items-center gap-1 text-sm font-bold text-ok" role="status"><Check aria-hidden className="size-4" />{vehOk}</p>}
              <Button type="submit" variant="primary" className="mt-3">Créer le véhicule</Button>
            </form>
            <form onSubmit={createContract} noValidate>
              <h3 className="font-plate text-lg font-semibold uppercase tracking-wide">Nouveau contrat</h3>
              <label className="mt-3 block text-sm font-bold" htmlFor="nv-vehicle">Véhicule</label>
              <select
                id="nv-vehicle" value={ctrVehicle} onChange={e => setCtrVehicleSel(e.target.value)}
                className={inputCls}
              >
                {vehicles.map(v => {
                  const blocked = vehicleBlock(v) !== null;
                  return (
                    <option key={v.id} value={v.id} disabled={blocked}>
                      {v.immat} — {v.marque} {v.modele}{blocked ? ' (NE PAS LOUER — échéance dépassée)' : ''}
                    </option>
                  );
                })}
              </select>
              <label className="mt-3 block text-sm font-bold" htmlFor="nv-client">Client *</label>
              <input
                id="nv-client" value={ctrClient} onChange={e => setCtrClient(e.target.value)} aria-invalid={!!ctrError} aria-describedby={ctrError ? 'nv-ctr-err' : undefined}
                placeholder="Nom du client" className={inputCls}
              />
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold" htmlFor="nv-debut">Début</label>
                  <input id="nv-debut" type="date" value={ctrDebut} onChange={e => setCtrDebut(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="block text-sm font-bold" htmlFor="nv-fin">Fin</label>
                  <input id="nv-fin" type="date" value={ctrFin} onChange={e => setCtrFin(e.target.value)} className={inputCls} />
                </div>
              </div>
              <label className="mt-3 block text-sm font-bold" htmlFor="nv-prix">Prix (€)</label>
              <input id="nv-prix" type="number" min="0" step="0.01" value={ctrPrix} onChange={e => setCtrPrix(e.target.value)} placeholder="450" className={inputCls} />
              <p className="mt-1 text-[13px] text-ink-2">Date vide : début aujourd’hui, fin dans 7 jours.</p>
              {ctrError && <p id="nv-ctr-err" role="alert" className="mt-2 flex items-center gap-1 text-sm font-bold text-stamp"><TriangleAlert aria-hidden className="size-4" />{ctrError}</p>}
              {ctrOk && <p className="mt-2 flex items-center gap-1 text-sm font-bold text-ok" role="status"><Check aria-hidden className="size-4" />{ctrOk}</p>}
              <Button type="submit" variant="primary" className="mt-3">Créer le contrat</Button>
            </form>
          </div>
        </details>

        <p className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
          <Check aria-hidden className="size-4 text-ok" />
 saasAuto — comptoir, remises, retours et rentabilité de la flotte.
          <Link href="/inspection" className="inline-flex items-center gap-1 font-bold text-ink underline decoration-brand-amber decoration-2 underline-offset-4 focus-visible:outline-3 focus-visible:outline-brand-amber">
            Ouvrir l’état des lieux <ArrowRight aria-hidden className="size-4" />
          </Link>
        </p>
      </div>
    </Shell>
  );
}

export default function HomePage() {
  return <HomeInner />;
}
