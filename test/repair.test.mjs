// Trust-boundary parsers + destructive-DB guards. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseVehicle, parseContract, parseFinance } from '../src/lib/repair.ts';
import { dbNameFromUrl, destructiveDbAllowed } from '../src/lib/db.ts';

test('parseContract rejects garbage that used to reach SQL', () => {
  assert.equal(parseContract({ id: 'c1', vehicleId: 'v1', client: 'X', debut: '2026-13-45', fin: '2026-01-02', prix: 10 }), null);
  assert.equal(parseContract({ id: 'c1', vehicleId: 'v1', client: 'X', debut: '2026-02-30', fin: '2026-03-01', prix: 10 }), null);
  assert.equal(parseContract({ id: 'c1', vehicleId: 'v1', client: 'X', debut: '2026-01-01', fin: '2026-01-02', prix: 'abc' }), null);
  assert.equal(parseContract({ id: 'c1', vehicleId: 'v1', debut: '2026-01-01', fin: '2026-01-02', prix: 10 }), null);
  assert.deepEqual(
    parseContract({ id: 'c1', vehicleId: 'v1', client: 'X', debut: '2026-01-01', fin: '2026-01-02', prix: '120.5' }),
    { id: 'c1', vehicleId: 'v1', client: 'X', debut: '2026-01-01', fin: '2026-01-02', prix: 120.5 });
});

test('parseFinance/parseVehicle reject bad shapes', () => {
  assert.equal(parseFinance({ id: 'f1', vehicleId: 'v1', type: 'bogus', label: 'x', amount: 1, date: '2026-01-01' }), null);
  assert.equal(parseFinance({ id: 'f1', vehicleId: 'v1', type: 'revenu', label: 'x', amount: 'abc', date: '2026-01-01' }), null);
  assert.equal(parseVehicle({ id: 'v1', immat: 'AA-1', annee: { y: 2024 } }), null);
  assert.ok(parseVehicle({ id: 'v1', immat: 'AA-1', annee: 2024, echeances: {} }));
});

test('dbNameFromUrl parses real URLs (no raw split tricks)', () => {
  assert.equal(dbNameFromUrl('postgresql://u:p@h:5432/saasauto_prod'), 'saasauto_prod');
  assert.equal(dbNameFromUrl('postgresql://u:p@h:5432/pro%64'), 'prod');
  assert.equal(dbNameFromUrl('postgresql://u:p@h'), '');
  assert.equal(dbNameFromUrl(undefined), '');
});

test('destructiveDbAllowed requires ALLOW_RESET=1 + disposable name', () => {
  const prev = process.env.ALLOW_RESET;
  try {
    delete process.env.ALLOW_RESET;
    assert.equal(destructiveDbAllowed('postgresql://u@h/saasauto_e2e'), false);
    process.env.ALLOW_RESET = '1';
    assert.equal(destructiveDbAllowed('postgresql://u@h/saasauto_e2e'), true);
    assert.equal(destructiveDbAllowed('postgresql://u@h/saasauto_verify'), true);
    assert.equal(destructiveDbAllowed('postgresql://u@h/saasauto_dev'), false);
    assert.equal(destructiveDbAllowed('postgresql://u@h/saasauto_prod'), false);
    assert.equal(destructiveDbAllowed('postgresql://u@h/pro%64_e2e'), false);
  } finally {
    if (prev === undefined) delete process.env.ALLOW_RESET; else process.env.ALLOW_RESET = prev;
  }
});
