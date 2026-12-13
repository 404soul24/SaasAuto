// DB proof harness (run after `npm run build`): fresh verify database, migrations
// up/down on empty+populated, idempotent backfill, guarded reset probe, concurrent
// contract+inspection writes with orphan checks, photo roundtrip.
// Env: DATABASE_URL_TEST (default postgresql://proto@127.0.0.1:55432/saasauto_verify)
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { seed, emptyInsp } from '../src/lib/domain.ts';
import { runMigrations } from '../scripts/db.migrate.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEST_URL = process.env.DATABASE_URL_TEST || 'postgresql://proto@127.0.0.1:55432/saasauto_verify';
const ADMIN_URL = TEST_URL.replace(/\/[^/?]+(\?.*)?$/, '/postgres$1');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function assert(cond, msg) { if (!cond) throw new Error(msg); console.log('PASS ' + msg); }
function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.once('listening', () => { const p = srv.address().port; srv.close(() => resolve(p)); });
    srv.listen(0, '127.0.0.1');
  });
}
async function waitForServer(port) {
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    try { const r = await fetch(`http://127.0.0.1:${port}/api/store`); if (r.status < 500) return; } catch {}
    await sleep(500);
  }
  throw new Error('server timeout');
}

if (!fs.existsSync(path.join(root, '.next', 'BUILD_ID'))) {
  throw new Error('build manquant: lancez `npm run build` avant `npm run test:db` (.next/BUILD_ID introuvable)');
}
const dbName = (() => { try { return decodeURIComponent(new URL(TEST_URL).pathname).replace(/^\//, ''); } catch { return ''; } })();
if (!/(_test|_verify|_e2e)$/i.test(dbName) || /prod/i.test(dbName) || !/^[A-Za-z0-9_-]+$/.test(dbName)) {
  throw new Error(`refus DROP DATABASE: DATABASE_URL_TEST doit nommer une base *_test/*_verify/*_e2e (reçu: "${dbName}")`);
}
const admin = new pg.Client({ connectionString: ADMIN_URL });
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
await admin.query(`CREATE DATABASE "${dbName}"`);
await admin.end();

const client = new pg.Client({ connectionString: TEST_URL });
await client.connect();
await runMigrations(client, 'up');
const tables = await client.query(`SELECT count(*)::int n FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('vehicles','contracts','finances','inspections','photos','history')`);
assert(tables.rows[0].n === 6, 'migration up on empty DB creates 6 tables');

const PORT = await freePort();
const nextBin = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
const server = spawn(process.execPath, [nextBin, 'start', '-p', String(PORT)], {
  cwd: root, stdio: 'ignore',
  env: { ...process.env, DATABASE_URL: TEST_URL, ALLOW_RESET: '' },
});
const base = `http://127.0.0.1:${PORT}`;
try {
  await waitForServer(PORT);

  // Unauthenticated/guard probe: reset must refuse without ALLOW_RESET=1 (no-auth local mode).
  const resetRes = await fetch(`${base}/api/store/reset`, { method: 'POST' });
  assert(resetRes.status === 403, `reset without ALLOW_RESET refused (got ${resetRes.status})`);

  let j = await (await fetch(`${base}/api/store`)).json();
  assert(j.empty === true && j.data === null, 'GET /api/store on empty DB reports empty');

  const s = seed();
  const bf1 = await (await fetch(`${base}/api/store/backfill`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: s }) })).json();
  assert(bf1.inserted === true, 'backfill #1 inserts into empty DB');
  const mutated = structuredClone(s); mutated.vehicles.push({ ...structuredClone(s.vehicles[0]), id: 'veh-SHOULD-NOT', immat: 'XX-000-XX' });
  const bf2 = await (await fetch(`${base}/api/store/backfill`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: mutated }) })).json();
  assert(bf2.inserted === false && bf2.data.vehicles.length === 3, 'backfill #2 is idempotent no-op (still 3 vehicles)');

  j = await (await fetch(`${base}/api/store`)).json();
  assert(j.data.vehicles.length === 3 && j.data.contracts.length === 2 && j.data.finances.length === 4, 'store roundtrip counts 3/2/4');
  const seedPhoto = j.data.inspections['ctr-demo'].remise.zones.capot.photos[0];
  assert(seedPhoto && seedPhoto.label === 'Photo de démonstration' && !('dataUrl' in seedPhoto), 'seed photo label-only roundtrips without dataUrl');

  // Concurrent writes: 10 contracts in parallel, then 10 inspection PUTs (1 photo each) in parallel.
  const vehId = s.vehicles[0].id;
  const ctrs = Array.from({ length: 10 }, (_, i) => ({ id: `ctr-conc-${i}`, vehicleId: vehId, client: `Conc ${i}`, debut: '2026-01-01', fin: '2026-01-02', prix: 100 }));
  const ctrResults = await Promise.all(ctrs.map(ct => fetch(`${base}/api/contracts`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ contract: ct }),
  })));
  assert(ctrResults.every(r => r.status === 201), '10 parallel contract creates all 201');

  const DATAURL = 'data:image/jpeg;base64,' + Buffer.from('fake-jpeg-bytes').toString('base64');
  const inspFor = i => { const insp = emptyInsp(); insp.zones.capot.photos = [{ ts: '2026-01-01T00:00:00.000Z', label: `conc-${i}.jpg`, dataUrl: DATAURL }]; insp.km = String(1000 + i); return insp; };
  const putResults = await Promise.all(ctrs.map((ct, i) => fetch(`${base}/api/store/inspection`, {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ contractId: ct.id, kind: 'remise', inspection: inspFor(i) }),
  })));
  assert(putResults.every(r => r.ok), '10 parallel inspection PUTs all succeed');

  const orphanPhotos = await client.query(`SELECT count(*)::int n FROM photos p LEFT JOIN inspections i ON i.contract_id=p.contract_id AND i.kind=p.kind WHERE i.contract_id IS NULL`);
  const inspCounts = await client.query(`SELECT count(*)::int n FROM inspections WHERE contract_id LIKE 'ctr-conc-%'`);
  const photoCounts = await client.query(`SELECT count(*)::int n FROM photos WHERE contract_id LIKE 'ctr-conc-%'`);
  assert(orphanPhotos.rows[0].n === 0, 'no orphan photos after concurrent writes');
  assert(inspCounts.rows[0].n === 20, `20 inspections for 10 concurrent contracts (got ${inspCounts.rows[0].n})`);
  assert(photoCounts.rows[0].n === 10, `10 photos persisted (got ${photoCounts.rows[0].n})`);

  j = await (await fetch(`${base}/api/store`)).json();
  const rt = j.data.inspections['ctr-conc-3'].remise.zones.capot.photos[0];
  assert(rt?.dataUrl === DATAURL && rt.label === 'conc-3.jpg', 'photo dataUrl roundtrips through API');

  // Invalid payload rejected server-side (strict parsers): garbage vehicle -> 400, bad contract prix -> 400 (not pg 500).
  const bad = await fetch(`${base}/api/vehicles`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ vehicle: { id: 42 } }) });
  assert(bad.status === 400, `invalid vehicle rejected with 400 (got ${bad.status})`);
  const badCtr = await fetch(`${base}/api/contracts`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ contract: { id: 'ctr-bad', vehicleId: vehId, client: 'X', debut: '2026-01-01', fin: '2026-01-02', prix: 'abc' } }) });
  assert(badCtr.status === 400, `contract with non-numeric prix rejected with 400 (got ${badCtr.status})`);
  // Duplicate id must surface as 409, never a silent 201 no-op.
  const dup = await fetch(`${base}/api/vehicles`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ vehicle: s.vehicles[0] }) });
  assert(dup.status === 409, `duplicate vehicle id rejected with 409 (got ${dup.status})`);
} finally {
  if (server.pid) spawnSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
}

// Migration down on populated DB, then up again on empty.
await runMigrations(client, 'down');
const afterDown = await client.query(`SELECT count(*)::int n FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('vehicles','contracts','finances','inspections','photos','history')`);
assert(afterDown.rows[0].n === 0, 'migration down on populated DB drops all 6 tables');
await runMigrations(client, 'up');
const afterUp = await client.query(`SELECT count(*)::int n FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('vehicles','contracts','finances','inspections','photos','history')`);
assert(afterUp.rows[0].n === 6, 'migration up again on empty DB recreates 6 tables');
await client.end();

const admin2 = new pg.Client({ connectionString: ADMIN_URL });
await admin2.connect();
await admin2.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
await admin2.end();
console.log('ALL DB CHECKS PASS');
