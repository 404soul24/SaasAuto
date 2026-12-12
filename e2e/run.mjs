import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVIDENCE = path.join(ROOT, 'evidence');
const VIDEO_DIR = path.join(EVIDENCE, 'video');
fs.mkdirSync(VIDEO_DIR, { recursive: true });

const MIME = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.webm':'video/webm' };

function findChrome() {
  const base = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  if (fs.existsSync(base)) {
    const dirs = fs.readdirSync(base).filter(d => /^chromium-\d+$/.test(d)).sort().reverse();
    for (const d of dirs) {
      const exe = path.join(base, d, 'chrome-win64', 'chrome.exe');
      if (fs.existsSync(exe)) return exe;
    }
  }
  throw new Error('Chromium introuvable dans %LOCALAPPDATA%\\ms-playwright\\chromium-*\\chrome-win64\\chrome.exe');
}

function startServer() {
  const server = http.createServer((req, res) => {
    try {
      let urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (urlPath === '/') urlPath = '/index.html';
      const filePath = path.join(ROOT, urlPath);
      if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404); res.end('Not found'); return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port })));
}

function pass(msg) { console.log('PASS ' + msg); }
function assert(cond, msg) { if (!cond) throw new Error(msg); }

async function waitContains(locator, text, timeout = 10000) {
  const deadline = Date.now() + timeout;
  let last = '';
  while (Date.now() < deadline) {
    try {
      const t = await locator.textContent({ timeout: 800 });
      last = t || '';
      if (last.includes(text)) return last;
    } catch (e) { last = String(e.message || e); }
    await new Promise(r => setTimeout(r, 120));
  }
  throw new Error('Texte attendu introuvable: "' + text + '" (vu: ' + last.slice(0, 300) + ')');
}

async function selectByText(page, selector, text) {
  const v = await page.evaluate(([sel, txt]) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error('Select introuvable: ' + sel);
    for (const opt of el.options) {
      if (opt.textContent.includes(txt)) {
        el.value = opt.value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return opt.value;
      }
    }
    throw new Error('Option "' + txt + '" absente dans ' + sel + ' (options: ' + [...el.options].map(o => o.textContent).join(' | ') + ')');
  }, [selector, text]);
  return v;
}

async function drawSignature(page) {
  const box = await page.locator('#sig-pad').boundingBox();
  assert(box, 'Canvas de signature sans boundingBox');
  await page.mouse.move(box.x + 20, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5, { steps: 12 });
  await page.mouse.move(box.x + box.width - 20, box.y + 40, { steps: 12 });
  await page.mouse.up();
}

async function signFlow(page) {
  await page.locator('#sig-modal').waitFor({ state: 'visible', timeout: 10000 });
  await drawSignature(page);
  await page.locator('#sig-ok').click();
  await waitContains(page.locator('#sig-title'), 'agent');
  await drawSignature(page);
  await page.locator('#sig-ok').click();
  await page.locator('#sig-modal').waitFor({ state: 'hidden', timeout: 10000 });
}

async function shot(locator, file) {
  await locator.scrollIntoViewIfNeeded();
  await locator.screenshot({ path: path.join(EVIDENCE, file) });
  console.log('  screenshot: evidence/' + file);
}

let browser, context, page, server;
try {
  const exe = findChrome();
  console.log('Chromium: ' + exe);
  const started = await startServer(); server = started.server;
  const url = 'http://127.0.0.1:' + started.port + '/';
  console.log('Serveur: ' + url);

  browser = await chromium.launch({ executablePath: exe, headless: true });
  context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true,
    recordVideo: { dir: VIDEO_DIR, size: { width: 390, height: 844 } }
  });
  page = await context.newPage();
  page.setDefaultTimeout(15000);

  // 1. Mobile : alerte J-30
  await page.goto(url);
  await page.locator('#alerts').waitFor({ state: 'visible' });
  await waitContains(page.locator('#alerts'), 'Visite technique');
  await waitContains(page.locator('#alerts'), 'J-20');
  pass('alerte J-30 visible (Visite technique, J-20)');

  // 2. Véhicule + contrat E2E
  await page.fill('#veh-immat', 'ZZ-999-ZZ');
  await page.fill('#veh-marque', 'Test');
  await page.fill('#veh-modele', 'E2E');
  await page.fill('#veh-annee', '2024');
  await page.click('#veh-create');
  await waitContains(page.locator('#veh-list'), 'ZZ-999-ZZ');
  pass('véhicule ZZ-999-ZZ créé');

  await selectByText(page, '#contract-vehicle', 'ZZ-999-ZZ');
  await page.fill('#contract-client', 'E2E Client');
  await page.fill('#contract-debut', '2026-12-12');
  await page.fill('#contract-fin', '2026-12-15');
  await page.fill('#contract-prix', '450');
  await page.click('#contract-create');
  await waitContains(page.locator('#contract-list'), 'E2E Client');
  pass('contrat E2E Client (450) créé');

  // 3. Remise mode A : zone Dommage + sévérité + photo, puis B, puis signature
  await selectByText(page, '#remise-contract', 'E2E Client');
  const remise = page.locator('#remise-panel');
  await remise.locator('[data-zone="capot"]').click();
  await page.locator('#btn-bad').click();
  await remise.locator('.sev-btn[data-sev="2"]').click();
  await page.locator('#btn-photo').click();
  await waitContains(remise.locator('.photo-list'), 'Photo démo');
  assert((await page.locator('#zone-title').textContent()).includes('Capot'), 'zone-title devrait être Capot');
  pass('remise mode A : Capot Dommage (Bosse) + photo horodatée');
  await shot(remise, 'mobile-remise.png');

  await remise.locator('.mode-btn[data-mode="B"]').click();
  assert((await page.locator('#zone-title').textContent()).includes('Capot'), 'après bascule B, zone-title devrait rester Capot');
  const badCls = await page.locator('#btn-bad').getAttribute('class');
  assert((badCls || '').includes('on-bad'), 'après bascule B, Capot devrait rester Dommage (classe: ' + badCls + ')');
  await waitContains(remise.locator('.photo-list'), 'Photo démo');
  pass('bascule mode B : état Capot conservé');
  await page.locator('#btn-next').click();
  assert((await page.locator('#zone-title').textContent()).includes('Avant gauche'), 'btn-next devrait passer à Avant gauche');

  await page.locator('#btn-sign').click();
  await signFlow(page);
  await waitContains(remise, 'État des lieux signé');
  pass('signature client puis agent : État des lieux signé');

  // 4. Retour : autre zone Dommage, comparaison
  await selectByText(page, '#retour-contract', 'E2E Client');
  const retourPanel = page.locator('#retour-panel');
  await retourPanel.locator('[data-zone="coffre"]').click();
  await page.locator('#ret-btn-bad').click();
  await retourPanel.locator('.sev-btn[data-sev="1"]').click();
  await page.locator('#ret-btn-photo').click();
  await page.locator('#ret-btn-sign').click();
  await signFlow(page);
  await waitContains(retourPanel, 'État des lieux signé');
  const newDmg = await page.locator('#new-damages').textContent();
  assert((await page.locator('#retour').textContent()).includes('Nouveaux dommages'), 'section Nouveaux dommages absente');
  assert(newDmg.includes('Coffre'), 'Nouveaux dommages devrait contenir Coffre (vu: ' + newDmg + ')');
  assert(!newDmg.includes('Capot'), 'Nouveaux dommages ne devrait pas contenir Capot (ancien dommage remise)');
  pass('retour signé : Nouveaux dommages contient Coffre (pas Capot)');
  await shot(page.locator('#retour'), 'mobile-retour.png');

  // 5. Rentabilité : revenu 1000 - dépense 250 = 750 pour le véhicule E2E
  await selectByText(page, '#fin-vehicle', 'ZZ-999-ZZ');
  await page.selectOption('#fin-type', 'revenu');
  await page.fill('#fin-label', 'Location E2E');
  await page.fill('#fin-amount', '1000');
  await page.click('#fin-add');
  const row = page.locator('#rent-table tr[data-vehicle-id]', { hasText: 'ZZ-999-ZZ' });
  await waitContains(row, '1');
  await page.selectOption('#fin-type', 'depense');
  await page.fill('#fin-label', 'Carburant E2E');
  await page.fill('#fin-amount', '250');
  await page.click('#fin-add');
  await waitContains(row, '750');
  const rowText = await row.textContent();
  assert(rowText.includes('750'), 'ligne ZZ-999-ZZ devrait afficher un net contenant 750 (vu: ' + rowText + ')');
  pass('rentabilité véhicule E2E : net 750 après revenu 1000 et dépense 250');
  await shot(page.locator('#rentabilite'), 'mobile-rentabilite.png');

  // 6. Desktop
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(400);
  await shot(page.locator('#alertes'), 'desktop-alertes.png');
  await shot(page.locator('#rentabilite'), 'desktop-rentabilite.png');
  pass('screenshots desktop alertes + rentabilité');

  await context.close(); context = null;
  const videos = fs.existsSync(VIDEO_DIR) ? fs.readdirSync(VIDEO_DIR).filter(f => f.endsWith('.webm')).map(f => 'evidence/video/' + f) : [];
  console.log('Vidéo: ' + (videos.join(', ') || '(aucune)'));
  await browser.close(); browser = null;
  server.close();
  console.log('E2E OK');
} catch (err) {
  console.error('FAIL ' + (err && err.message ? err.message : err));
  try {
    if (page) { fs.mkdirSync(EVIDENCE, { recursive: true }); await page.screenshot({ path: path.join(EVIDENCE, 'failure.png'), fullPage: true }); console.log('  screenshot échec: evidence/failure.png'); }
  } catch (e) { console.error('  (screenshot échec impossible: ' + e.message + ')'); }
  try { if (context) await context.close(); } catch (e) {}
  try { if (browser) await browser.close(); } catch (e) {}
  try { if (server) server.close(); } catch (e) {}
  process.exit(1);
}
