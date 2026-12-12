// Domain invariants from PRODUCT.md, encoded as tests (deadline bands,
// all-clear, signature gate, return diff). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ZONES, deadlinesOf, isAllClear, emptyInsp, assessedCount,
  signatureBlockers, canSign, newDamages, isoPlus,
  vehicleBlock, blockReason, contractsToday, activeContract, financeTotals, kmError, typedSignatureValid, signatureState,
} from '../src/lib/domain.ts';

const veh = (id, echeances) => ({ id, immat: id, marque: 'T', modele: 'T', annee: 2024, echeances });
const eche = over => ({ technique: isoPlus(90), assurance: isoPlus(90), vignette: isoPlus(90), vidange: isoPlus(90), ...over });

test('deadlines: overdue most-overdue first, upcoming <=30d, 31d excluded', () => {
  const { overdue, upcoming } = deadlinesOf([
    veh('A', eche({ technique: isoPlus(-12), assurance: isoPlus(3) })),
    veh('B', eche({ vignette: isoPlus(-1), vidange: isoPlus(31) })),
    veh('C', eche({ assurance: isoPlus(0) })),
  ]);
  assert.deepEqual(overdue.map(d => d.immat), ['A', 'B']);
  assert.deepEqual(upcoming.map(d => d.immat), ['C', 'A']); // 0d before 3d, 31d nowhere
});

test('all-clear only when nothing overdue and nothing due within 30d', () => {
  assert.equal(isAllClear([veh('A', eche({}))]), true);
  assert.equal(isAllClear([veh('A', eche({ technique: isoPlus(-1) }))]), false);
  assert.equal(isAllClear([veh('A', eche({ technique: isoPlus(5) }))]), false);
});

const complete = () => {
  const i = emptyInsp();
  ZONES.forEach(z => { i.zones[z.id] = { status: 'ok', sev: null, photos: [] }; });
  i.km = '45210'; i.fuel = '3/4';
  return i;
};

test('signature gate: zones assessed + numeric km + fuel + real mark', () => {
  assert.ok(signatureBlockers(emptyInsp()).length >= 3);
  assert.deepEqual(signatureBlockers(complete()), []);
  const badKm = complete(); badKm.km = '45a10';
  assert.match(signatureBlockers(badKm).join(' '), /kilométrage invalide/);
  const noFuel = complete(); noFuel.fuel = '';
  assert.match(signatureBlockers(noFuel).join(' '), /carburant manquant/);
  assert.equal(canSign(complete(), true), true);
  assert.equal(canSign(complete(), false), false);
  assert.equal(canSign(emptyInsp(), true), false);
  assert.equal(assessedCount(emptyInsp()), 0);
  assert.equal(assessedCount(complete()), ZONES.length);
});

test('return diff: new damage and increased severity only', () => {
  const remise = complete(); const retour = complete();
  retour.zones.coffre = { status: 'bad', sev: 1, photos: [] };
  remise.zones.capot = { status: 'bad', sev: 1, photos: [] };
  retour.zones.capot = { status: 'bad', sev: 3, photos: [] };
  remise.zones.hab = { status: 'bad', sev: 2, photos: [] }; // retour hab ok -> not new
  const diff = newDamages(remise, retour).join('\n');
  assert.match(diff, /Coffre — Rayure \(nouveau\)/);
  assert.match(diff, /Capot .*\(sévérité augmentée\)/);
  assert.doesNotMatch(diff, /Habitacle/);
});

test('vehicleBlock/blockReason: most overdue blocks, clear vehicle passes', () => {
  const blocked = veh('A', eche({ technique: isoPlus(-12), assurance: isoPlus(-2) }));
  const d = vehicleBlock(blocked);
  assert.equal(d.kind, 'technique');
  assert.match(blockReason(d), /Visite technique dépassée depuis 12 j/);
  assert.equal(vehicleBlock(veh('B', eche({}))), null);
  // Blank echeances ('') are excluded by deadlinesOf, hence never block.
  assert.equal(vehicleBlock(veh('C', { technique: '', assurance: '', vignette: '', vidange: '' })), null);
});

test('financeTotals: rev/dep/net per vehicle, other vehicles ignored', () => {
  const fins = [
    { id: '1', vehicleId: 'A', type: 'revenu', label: 'L', amount: 520, date: '2026-01-01' },
    { id: '2', vehicleId: 'A', type: 'depense', label: 'C', amount: 80, date: '2026-01-01' },
    { id: '3', vehicleId: 'B', type: 'revenu', label: 'L', amount: 999, date: '2026-01-01' },
    { id: '4', vehicleId: 'A', type: 'revenu', label: 'NaN', amount: 'x', date: '2026-01-01' },
  ];
  assert.deepEqual(financeTotals(fins, 'A'), { rev: 520, dep: 80, net: 440 });
  assert.deepEqual(financeTotals(fins, 'Z'), { rev: 0, dep: 0, net: 0 });
});

test('kmError / typedSignatureValid', () => {
  assert.equal(kmError({ km: '' }), null);
  assert.equal(kmError({ km: '45210' }), null);
  assert.match(kmError({ km: '45a10' }), /invalide/);
  assert.match(kmError({ km: '45 210' }), /invalide/);
  assert.equal(typedSignatureValid('S. Martin', 'S. Martin'), true);
  assert.equal(typedSignatureValid('martin', 'S. Martin'), true); // surname, case-insensitive
  assert.equal(typedSignatureValid('S. Durand', 'S. Martin'), false); // wrong surname
  assert.equal(typedSignatureValid('Ma', 'S. Martin'), false); // too short
  assert.equal(typedSignatureValid('Agent Comptoir'), true); // no client name: length only
  assert.equal(typedSignatureValid('Ag', undefined), false);
  assert.equal(typedSignatureValid('José García', 'José García'), true); // accents normalized
});

test('signatureState: blockers include vehicle block, ready needs mark + zero blockers', () => {
  const ok = signatureState(complete(), { vehBlocked: null, mark: true });
  assert.deepEqual(ok.blockers, []);
  assert.equal(ok.ready, true);
  assert.equal(signatureState(complete(), { vehBlocked: null, mark: false }).ready, false);
  const vehBlocked = 'véhicule NE PAS LOUER — Visite technique dépassée depuis 12 j';
  const blockedState = signatureState(complete(), { vehBlocked, mark: true });
  assert.deepEqual(blockedState.blockers, [vehBlocked]);
  assert.equal(blockedState.ready, false);
  const incomplete = signatureState(emptyInsp(), { vehBlocked: null, mark: true });
  assert.ok(incomplete.blockers.length >= 3);
  assert.equal(incomplete.ready, false);
});

test('contractsToday / activeContract', () => {
  const today = isoPlus(0);
  const cs = [
    { id: '1', vehicleId: 'A', client: 'X', debut: today, fin: isoPlus(7), prix: 1 },
    { id: '2', vehicleId: 'B', client: 'Y', debut: isoPlus(-3), fin: today, prix: 1 },
    { id: '3', vehicleId: 'A', client: 'Z', debut: isoPlus(-1), fin: isoPlus(1), prix: 1 },
  ];
  const { remises, retours } = contractsToday(cs, today);
  assert.deepEqual(remises.map(c => c.id), ['1']);
  assert.deepEqual(retours.map(c => c.id), ['2']);
  assert.equal(activeContract(cs, 'A', today).id, '3'); // last matching wins, as before
  assert.equal(activeContract(cs, 'B', today).id, '2'); // fin === today is still active
  assert.equal(activeContract(cs, 'C', today), undefined);
});
