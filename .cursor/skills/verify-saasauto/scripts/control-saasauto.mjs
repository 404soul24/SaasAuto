// verify-saasauto harness: start/stop/doctor a production instance and drive
// mapped features with playwright-core + the ms-playwright Chromium build
// (same browser discovery as e2e/run.mjs). Each drive uses a fresh browser
// context, so localStorage starts empty. Seed data is deterministic relative
// to today ONLY in fallback mode (no reachable DATABASE_URL) or against an
// empty/reset DB — with a live Postgres store, /api/store wins over the fresh
// context and mutations leak across drives (see SKILL.md Launch).
// Evidence goes to evidence/verify-saasauto/<scenario>/.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, '../../../..');
const runDir = path.join(scriptDir, '..', '.run');
const evidenceRoot = path.join(root, 'evidence', 'verify-saasauto');
const requireRoot = createRequire(path.join(root, 'package.json'));
const { chromium } = requireRoot('playwright-core');

const args = process.argv.slice(2);
const cmd = args[0];
function opt(name, dflt) { const i = args.indexOf(`--${name}`); return i > -1 ? args[i + 1] : dflt; }
const PORT = opt('port', process.env.VERIFY_PORT || '4317');
const BASE = `http://127.0.0.1:${PORT}`;
const pidFile = path.join(runDir, `server-${PORT}.json`);
const sleep = ms => new Promise(r => setTimeout(r, ms));

function fail(msg) { console.error('FAIL ' + msg); process.exit(1); }
function readBuildId() { try { return fs.readFileSync(path.join(root, '.next', 'BUILD_ID'), 'utf8').trim(); } catch { return null; } }
function readPid() { try { return JSON.parse(fs.readFileSync(pidFile, 'utf8')); } catch { return null; } }

function findChrome() {
  if (process.env.SAASAUTO_CHROME) return process.env.SAASAUTO_CHROME;
  const base = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  const dirs = fs.readdirSync(base).filter(d => /^chromium-\d+$/.test(d)).sort().reverse();
  if (!dirs.length) fail(`no chromium-* build under ${base}; set SAASAUTO_CHROME`);
  return path.join(base, dirs[0], 'chrome-win64', 'chrome.exe');
}

async function waitPort(timeout = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { const r = await fetch(BASE + '/'); if (r.status < 500) return; } catch {}
    await sleep(500);
  }
  fail(`server timeout on ${BASE}`);
}

async function usableHome(page) {
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.waitForSelector('text=Aujourd’hui au comptoir', { timeout: 30000 });
}

async function start() {
  const existing = readPid();
  if (existing) fail(`instance already started for port ${PORT} (pid ${existing.pid}); run stop first or pick another --port`);
  if (!readBuildId()) {
    console.log('no .next/BUILD_ID — running npm run build');
    const b = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
    if (b.status !== 0) fail('build failed');
  }
  fs.mkdirSync(runDir, { recursive: true });
  // Spawn next directly (not via npm.cmd): the recorded pid IS the listening
  // process, so taskkill /T in stop() cannot orphan a re-parented grandchild.
  const child = spawn(process.execPath, [path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-p', PORT],
    { cwd: root, stdio: 'ignore', detached: true });
  const rec = { pid: child.pid, port: Number(PORT), url: BASE, buildId: readBuildId(), startedAt: new Date().toISOString() };
  fs.writeFileSync(pidFile, JSON.stringify(rec, null, 2));
  if (child.unref) child.unref();
  await waitPort();
  const browser = await chromium.launch({ executablePath: findChrome(), headless: true });
  try {
    const page = await browser.newPage();
    await usableHome(page); // hydrated + seeded, not just a listening process
  } catch (e) {
    fail(`server answers but home is not usable (seed/hydration?): ${e.message} — run stop, fix, restart`);
  } finally { await browser.close(); }
  console.log(`READY ${JSON.stringify(rec)}`);
}

async function doctor() {
  const rec = readPid();
  if (!rec) fail(`no instance started by this helper on port ${PORT} — refusing to drive a foreign instance; run: start --port ${PORT}`);
  const buildId = readBuildId();
  if (buildId !== rec.buildId) fail(`build mismatch: running ${rec.buildId}, on disk ${buildId} — run stop, rebuild, start`);
  const r = await fetch(BASE + '/').catch(() => null);
  if (!r || r.status >= 500) fail(`no healthy HTTP response at ${BASE}`);
  const browser = await chromium.launch({ executablePath: findChrome(), headless: true });
  let seedVisible = false;
  try {
    const page = await browser.newPage();
    await usableHome(page);
    seedVisible = (await page.locator('text=AA-123-AA').count()) >= 1;
  } catch (e) { await browser.close(); fail(`home not usable: ${e.message}`); }
  await browser.close();
  if (!seedVisible) fail('seed vehicle AA-123-AA not visible in a fresh context — wrong instance or broken seed');
  console.log(JSON.stringify({ ok: true, url: BASE, buildId, pid: rec.pid, seedVisible }));
}

async function stop() {
  const rec = readPid();
  if (!rec) { console.log(`nothing started by this helper on port ${PORT}`); return; }
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(rec.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    try { process.kill(-rec.pid, 'SIGTERM'); } catch { try { process.kill(rec.pid, 'SIGTERM'); } catch {} }
  }
  for (let i = 0; i < 10; i++) {
    const r = await fetch(BASE + '/').catch(() => null);
    if (!r) break;
    await sleep(500);
  }
  const still = await fetch(BASE + '/').then(() => true).catch(() => false);
  if (still) fail(`pid ${rec.pid} killed but ${BASE} still answers — pid file kept for inspection; kill the recorded pid tree manually`);
  fs.rmSync(pidFile, { force: true });
  console.log(`stopped pid ${rec.pid} (port ${PORT}); pid file removed, evidence untouched`);
}

async function drive(scenario) {
  if (!readPid()) fail(`no instance started by this helper on port ${PORT}; run start first (doctor refuses foreign instances)`);
  const outDir = path.join(evidenceRoot, scenario);
  fs.mkdirSync(outDir, { recursive: true });
  const log = [];
  const say = m => { log.push(m); console.log(m); };
  const assert = (cond, msg) => { if (!cond) throw new Error(msg); say('PASS ' + msg); };
  const browser = await chromium.launch({ executablePath: findChrome(), headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  let shot = 'final.png';
  let shotDone = false;
  try {
    if (scenario === 'deadlines') {
      await usableHome(page);
      await page.waitForSelector('text=ÉCHÉANCES DÉPASSÉES');
      const order = await page.evaluate(() => {
        const body = document.body.innerText; const txt = s => body.indexOf(s);
        return { overdue: txt('BB-456-BB'), upcomingLabel: txt('À VENIR ≤ 30 J'), allClear: txt('Aucune échéance dépassée ni à venir') };
      });
      assert(order.overdue > -1 && order.upcomingLabel > -1 && order.overdue < order.upcomingLabel, 'overdue band precedes upcoming (BB-456-BB before the À VENIR ≤ 30 J band; stamp is CSS-uppercased)');
      assert(order.allClear === -1, 'no all-clear while overdue deadlines exist');
      assert((await page.locator('text=dépassée depuis 12 j').count()) >= 1, 'most-overdue shows elapsed days (12 j, BB-456-BB technique)');
      assert((await page.locator('text=Remise bloquée — ne pas louer').count()) >= 1, 'AA-123-AA (assurance dépassée) remise CTA is blocked');
      assert((await page.locator('text=Démarrer la remise').count()) === 0, 'no unguarded remise CTA for blocked vehicle');
      shot = 'home-deadlines.png';
    } else if (scenario === 'signature-blocked') {
      await page.goto(BASE + '/inspection?contract=ctr-demo&kind=remise', { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-zone="capot"]');
      await page.locator('[data-zone="capot"]').focus();
      await page.keyboard.press('Enter');
      await page.waitForSelector('#zone-title:text-is("Capot")');
      say('PASS keyboard Enter selects SVG zone (Capot)');
      await page.getByRole('button', { name: 'RAS', exact: true }).click();
      assert((await page.getByRole('button', { name: 'RAS', exact: true }).getAttribute('aria-pressed')) === 'true', 'RAS toggle exposes aria-pressed=true');
      await page.getByRole('button', { name: /Relire/ }).click();
      await page.waitForSelector('text=Récapitulatif avant signature');
      assert((await page.locator('text=Signature impossible').count()) >= 1, 'signature blocked with unassessed zones, recap visible');
      assert((await page.getByRole('button', { name: /Valider la signature client/ }).count()) === 0, 'no signature confirm while blocked');
      shot = 'recap-blocked.png';
      await page.screenshot({ path: path.join(outDir, shot), fullPage: true }); // proving state is the open recap; the generic end-of-drive shot would be post-Escape
      shotDone = true;
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      const focusBack = await page.evaluate(() => document.activeElement?.textContent || '');
      assert(/Relire/.test(focusBack), 'Escape closes dialog and focus returns to Sign button');
    } else if (scenario === 'signing') {
      await page.goto(BASE + '/inspection?contract=ctr-demo&kind=remise', { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-zone="capot"]');
      await page.locator('select').selectOption('ctr-retour');
      await page.waitForTimeout(400);
      for (const zid of ['pcav', 'capot', 'avgg', 'avd', 'hab', 'arr', 'coffre', 'pcar']) {
        await page.locator(`[data-zone="${zid}"]`).click();
        await page.getByRole('button', { name: 'RAS', exact: true }).click();
      }
      say('PASS all 8 zones marked RAS on ctr-retour');
      await page.fill('#insp-km', '38200');
      await page.fill('#insp-fuel', '3/4');
      await page.getByRole('button', { name: /Relire/ }).click();
      await page.waitForSelector('text=Récapitulatif avant signature');
      await page.getByRole('button', { name: /Taper mon nom/ }).click();
      const confirmBtn = page.getByRole('button', { name: /Valider la signature client/ });
      assert(await confirmBtn.isDisabled(), 'typed signature: confirm disabled while name blank');
      await page.locator('#sig-typed').fill('L. Petit');
      assert(!(await confirmBtn.isDisabled()), 'typed signature: confirm enables with typed client name');
      await confirmBtn.click();
      await page.waitForSelector('text=Signature de l’agent');
      await page.locator('#sig-typed').fill('Agent Comptoir');
      await page.getByRole('button', { name: /Signaler et terminer/ }).click();
      await page.waitForSelector('text=État des lieux remise signé');
      say('PASS client+agent typed signatures complete the signing');
      assert((await page.locator('text=verrouillé').count()) >= 1, 'signed inspection shows locked state');
      shot = 'signed.png';
    } else if (scenario === 'return-diff') {
      await page.goto(BASE + '/inspection?contract=ctr-demo&kind=retour', { waitUntil: 'networkidle' });
      await page.waitForSelector('text=Nouveaux dommages depuis la remise');
      const diffTxt = await page.locator('#diff-title').locator('..').innerText();
      assert(diffTxt.includes('Coffre'), 'return diff shows Coffre as new damage');
      assert(diffTxt.includes('Capot'), 'return diff shows Capot (Bosse sev 2 at return vs Rayure sev 1 at remise, severity raised)');
      shot = 'return-diff.png';
    } else if (scenario === 'fleet-admin') {
      await usableHome(page);
      const future = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
      await page.fill('#reg-veh-2', future);
      await page.locator('#veh-veh-2').getByRole('button', { name: 'Régulariser' }).click();
      await page.waitForTimeout(500);
      assert((await page.locator('#veh-veh-2').getByText('Ne pas louer').count()) === 0, 'regularize: BB-456-BB stamp clears after future technique date');
      assert((await page.locator('#veh-veh-2').getByText('Disponible').count()) >= 1, 'regularize: BB-456-BB becomes Disponible');
      await page.fill('#fin-amount', '100');
      await page.fill('#fin-label', 'Location rollout');
      await page.getByRole('button', { name: 'Ajouter l’écriture' }).click();
      await page.waitForSelector('text=760,00');
      say('PASS finance entry: AA-123-AA net 660 -> 760 after +100 revenu');
      await page.getByText('Créer un véhicule ou un contrat').click();
      await page.fill('#nv-immat', 'ZZ-999-ZZ');
      await page.fill('#nv-marque', 'Test');
      await page.fill('#nv-modele', 'Rollout');
      await page.getByRole('button', { name: 'Créer le véhicule' }).click();
      await page.waitForSelector('text=ZZ-999-ZZ');
      say('PASS vehicle form: ZZ-999-ZZ created with full fields');
      await page.fill('#nv-client', 'Date Test');
      await page.fill('#nv-debut', '2026-12-20');
      await page.fill('#nv-fin', '2026-12-10');
      await page.getByRole('button', { name: 'Créer le contrat' }).click();
      await page.waitForSelector('text=avant le début');
      say('PASS contract form: fin before debut rejected inline');
      shot = 'home-fleet-admin.png';
    } else {
      fail(`unknown scenario "${scenario}" — use deadlines|signature-blocked|signing|return-diff|fleet-admin`);
    }
    if (!shotDone) await page.screenshot({ path: path.join(outDir, shot), fullPage: true });
    fs.writeFileSync(path.join(outDir, 'page.txt'), await page.evaluate(() => document.body.innerText));
    say(`EVIDENCE ${path.join(outDir, shot)}`);
    say('ALL CHECKS PASS ' + scenario);
  } catch (e) {
    say('FAIL ' + e.message);
    try { await page.screenshot({ path: path.join(outDir, 'failure.png'), fullPage: true }); } catch {}
    fs.writeFileSync(path.join(outDir, 'result.txt'), log.join('\n'));
    await browser.close();
    fail(`${scenario} — see ${path.join(outDir, 'failure.png')} and result.txt`);
  }
  fs.writeFileSync(path.join(outDir, 'result.txt'), log.join('\n') + '\n');
  await ctx.close(); await browser.close();
}

const usage = 'usage: control-saasauto.mjs start|doctor|stop|drive <scenario> [--port 4317]';
if (cmd === 'start') await start();
else if (cmd === 'doctor') await doctor();
else if (cmd === 'stop') await stop();
else if (cmd === 'drive') { if (!args[1]) fail(usage); await drive(args[1]); }
else fail(usage);
