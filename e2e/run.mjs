// E2E (Next.js app): screenshots (desktop+mobile, home+inspection) and behavior asserts.
// Run `npm run build` first, then `npm run test:e2e`.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { truncateAllTx } from '../src/lib/store-server.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const requireRoot = createRequire(path.join(root, 'package.json'));
const { chromium } = requireRoot('playwright-core');
const EVIDENCE = path.join(root, 'evidence');
fs.mkdirSync(EVIDENCE, { recursive: true });

if (!fs.existsSync(path.join(root, '.next'))) {
  console.error('FAIL: .next build missing — run npm run build first');
  process.exit(1);
}

function findChrome() {
  const base = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  if (!fs.existsSync(base)) throw new Error(`Chrome not found: ${base} missing — install Playwright Chromium (npx playwright-core install chromium)`);
  const dirs = fs.readdirSync(base).filter(d => /^chromium-\d+$/.test(d)).sort().reverse();
  const exe = dirs[0] ? path.join(base, dirs[0], 'chrome-win64', 'chrome.exe') : '';
  if (!exe || !fs.existsSync(exe)) throw new Error(`Chrome not found under ${base} — install Playwright Chromium (npx playwright-core install chromium)`);
  return exe;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => { const { port } = srv.address(); srv.close(() => resolve(port)); });
  });
}
async function waitForServer(port, timeout = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/`);
      const body = await r.text();
      if (r.status < 500 && body.includes('saasAuto')) return;
    } catch {}
    await sleep(500);
  }
  throw new Error('server timeout or wrong server responding');
}
function assert(cond, msg) { if (!cond) throw new Error(msg); console.log('PASS ' + msg); }

const PORT = await freePort();
const nextBin = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
const server = spawn(process.execPath, [nextBin, 'start', '-p', String(PORT)], { cwd: root, stdio: 'ignore' });
function killTree() {
  if (!server.pid) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
  else { try { server.kill('SIGKILL'); } catch {} }
}
let browser;
try {
  await waitForServer(PORT);
  // Server is now the system of record: truncate so the first fresh-context load
  // backfills seed() deterministically, exactly like a fresh localStorage did.
  // Guarded like the product reset, plus a disposable-name requirement; fails loudly.
  if (process.env.DATABASE_URL) {
    let dbName = '';
    try { dbName = decodeURIComponent(new URL(process.env.DATABASE_URL).pathname).replace(/^\//, ''); } catch { /* dbName stays '' */ }
    if (process.env.ALLOW_RESET !== '1' || !/(_e2e|_test|_verify)$/i.test(dbName) || /prod/i.test(dbName)) {
      throw new Error(`refus TRUNCATE e2e: DATABASE_URL doit nommer une base *_e2e/*_test/*_verify (reçu: "${dbName}") et ALLOW_RESET=1 est requis`);
    }
    const pg = requireRoot('pg');
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    try {
      await truncateAllTx(c);
      console.log('db truncated for deterministic e2e seed');
    } finally { await c.end(); }
  }
  const exe = findChrome();
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const base = `http://127.0.0.1:${PORT}`;

  // --- Screenshots, fresh storage ---
  for (const [name, vp] of [
    ['desktop', { width: 1440, height: 1000 }],
    ['mobile', { width: 390, height: 844 }],
  ]) {
    const ctx = await browser.newContext({ viewport: vp });
    const page = await ctx.newPage();
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Aujourd’hui au comptoir');
    await page.screenshot({ path: path.join(EVIDENCE, `redesign-home-${name}.png`), fullPage: true });
    console.log('shot redesign-home-' + name);
    await page.goto(base + '/inspection?contract=ctr-demo&kind=retour', { waitUntil: 'networkidle' });
    await page.waitForSelector('text=État des lieux');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(EVIDENCE, `redesign-inspection-${name}.png`), fullPage: true });
    console.log('shot redesign-inspection-' + name);
    await ctx.close();
  }

  // --- Behavior ---
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.waitForSelector('text=ÉCHÉANCES DÉPASSÉES');

  // 1. Overdue before upcoming in document order; never all-clear while overdue exists.
  const order = await page.evaluate(() => {
    const body = document.body.innerText;
    const txt = s => body.indexOf(s);
    return { overdue: txt('BB-456-BB'), upcomingLabel: txt('Visite technique'), allClear: txt('Aucune échéance dépassée ni à venir') };
  });
  assert(order.overdue > -1 && order.overdue < order.upcomingLabel, 'overdue band precedes upcoming (BB-456-BB before technique J-20)');
  assert(order.allClear === -1, 'no all-clear while overdue deadlines exist');
  const overdueDays = await page.locator('text=dépassée depuis 12 j').count();
  assert(overdueDays >= 1, 'most-overdue shows elapsed days (12 j, BB-456-BB technique)');

  assert(await page.locator('text=Remise bloquée — ne pas louer').count() >= 1, 'AA-123-AA (assurance dépassée) remise CTA is blocked');
  assert(await page.locator('text=Démarrer la remise').count() === 0, 'no unguarded remise CTA for blocked vehicle');

  // 2. Reset requires confirmation naming consequence; cancel preserves.
  await page.getByRole('button', { name: 'Réinitialiser la démo' }).first().click();
  await page.waitForSelector('text=irréversible');
  assert(true, 'reset confirmation names irreversible consequence');
  await page.getByRole('button', { name: /Annuler, rien effacer/ }).click();
  await page.waitForTimeout(300);
  assert(await page.locator('text=AA-123-AA').count() >= 1, 'cancel reset preserves data');

  // 3. Inspection: keyboard zone, aria-pressed.
  await page.goto(base + '/inspection?contract=ctr-demo&kind=remise', { waitForSelector: 'text=Schéma' });
  await page.waitForSelector('[data-zone="capot"]');
  await page.locator('[data-zone="capot"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('#zone-title:text-is("Capot")');
  assert(true, 'keyboard Enter selects SVG zone (Capot)');
  await page.getByRole('button', { name: 'RAS', exact: true }).click();
  const rasPressed = await page.getByRole('button', { name: 'RAS', exact: true }).getAttribute('aria-pressed');
  assert(rasPressed === 'true', 'RAS toggle exposes aria-pressed=true');

  // 4. Signature blocked while zones unassessed, recap shown first.
  await page.getByRole('button', { name: /Relire/ }).click();
  await page.waitForSelector('text=Récapitulatif avant signature');
  assert(await page.locator('text=Signature impossible').count() >= 1, 'signature blocked with unassessed zones, recap visible');
  assert(await page.getByRole('button', { name: /Valider la signature client/ }).count() === 0, 'no signature confirm while blocked');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const focusBack = await page.evaluate(() => document.activeElement?.textContent || '');
  assert(/Relire/.test(focusBack), 'Escape closes dialog and focus returns to Sign button');

  // 5. Complete zones on the unblocked contract (CC-789-CC) -> typed signature -> signed.
  // (ctr-demo remise stays signature-blocked by the vehicle blocker: assurance dépassée.)
  await page.locator('select').selectOption('ctr-retour');
  await page.waitForTimeout(400);
  const zones = ['pcav', 'capot', 'avgg', 'avd', 'hab', 'arr', 'coffre', 'pcar'];
  for (const zid of zones) {
    await page.locator(`[data-zone="${zid}"]`).click();
    await page.getByRole('button', { name: 'RAS', exact: true }).click();
  }
  await page.fill('#insp-km', '38200');
  await page.fill('#insp-fuel', '3/4');
  await page.getByRole('button', { name: /Relire/ }).click();
  await page.waitForSelector('text=Récapitulatif avant signature');
  await page.getByRole('button', { name: /Taper mon nom/ }).click();
  const confirmBtn = page.getByRole('button', { name: /Valider la signature client/ });
  assert(await confirmBtn.isDisabled(), 'typed signature: confirm disabled while name blank');
  await page.locator('#sig-typed').fill('L. Petit');
  assert(!(await confirmBtn.isDisabled()), 'typed signature: confirm enables with typed name');
  await confirmBtn.click();
  await page.waitForSelector('text=Signature de l’agent');
  await page.locator('#sig-typed').fill('Agent Comptoir');
  await page.getByRole('button', { name: /Signaler et terminer/ }).click();
  await page.waitForSelector('text=État des lieux remise signé');
  assert(true, 'client+agent typed signatures complete the signing');

  // 6. Retour diff (seeded ctr-demo: remise capot Rayure -> retour capot Bosse + coffre nouveau).
  await page.locator('select').selectOption('ctr-demo');
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  await page.waitForSelector('text=Nouveaux dommages depuis la remise');
  const diffTxt = await page.locator('#diff-title').locator('..').innerText();
  assert(diffTxt.includes('Coffre'), 'return diff shows Coffre as new damage');
  assert(diffTxt.includes('Capot'), 'return diff shows Capot (bad at return vs RAS at remise)');

  // 7. Rollout functions: regularize deadline, finance entry, full vehicle form, contract date guard, photo delete.
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  const future = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  await page.fill('#reg-veh-2', future);
  await page.locator('#veh-veh-2').getByRole('button', { name: 'Régulariser' }).click();
  await page.waitForTimeout(500);
  assert(await page.locator('#veh-veh-2').getByText('Ne pas louer').count() === 0, 'regularize: BB-456-BB stamp clears after future technique date');
  assert(await page.locator('#veh-veh-2').getByText('Disponible').count() >= 1, 'regularize: BB-456-BB becomes Disponible');

  await page.fill('#fin-amount', '100');
  await page.fill('#fin-label', 'Location rollout');
  await page.getByRole('button', { name: 'Ajouter l’écriture' }).click();
  await page.waitForSelector('text=760,00');
  assert(true, 'finance entry: AA-123-AA net 660 -> 760 after +100 revenu');

  await page.getByText('Créer un véhicule ou un contrat').click();
  await page.fill('#nv-immat', 'ZZ-999-ZZ');
  await page.fill('#nv-marque', 'Test');
  await page.fill('#nv-modele', 'Rollout');
  await page.getByRole('button', { name: 'Créer le véhicule' }).click();
  await page.waitForSelector('text=ZZ-999-ZZ');
  assert(true, 'vehicle form: ZZ-999-ZZ created with full fields');

  await page.fill('#nv-client', 'Date Test');
  await page.fill('#nv-debut', '2026-12-20');
  await page.fill('#nv-fin', '2026-12-10');
  await page.getByRole('button', { name: 'Créer le contrat' }).click();
  await page.waitForSelector('text=avant le début');
  assert(true, 'contract form: fin before debut rejected inline');

  await page.goto(base + '/inspection?contract=ctr-demo&kind=remise', { waitForSelector: '[data-zone="capot"]' });
  await page.locator('[data-zone="capot"]').click();
  await page.waitForSelector('text=Photo de démonstration');
  await page.getByRole('button', { name: /Retirer la photo/ }).click();
  await page.waitForTimeout(400);
  assert(await page.locator('text=Photo de démonstration').count() === 0, 'photo delete: seeded capot photo removed pre-signing');

  await ctx.close();
  console.log('ALL BEHAVIOR CHECKS PASS');
} finally {
  try { if (browser) await browser.close(); } catch {}
  try { killTree(); } catch {}
}
