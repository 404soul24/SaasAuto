// verify-saasauto skill contract: feature files keep only entry points and
// traps prose cannot encode; driving steps live in control-saasauto.mjs
// (its PASS lines name the replacement). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const skillDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '.cursor/skills/verify-saasauto');
const featuresDir = path.join(skillDir, 'features');
const featureFiles = fs.readdirSync(featuresDir).filter(f => f.endsWith('.md') && f !== 'README.md').sort();

test('feature files have exactly How-to-get-to-it then Gotchas sections', () => {
  for (const f of featureFiles) {
    const h2 = fs.readFileSync(path.join(featuresDir, f), 'utf8')
      .split('\n').filter(l => l.startsWith('## ')).map(l => l.slice(3).trim());
    assert.deepEqual(h2, ['How to get to it (user POV)', 'Gotchas'], `${f}: ${h2.join(', ')}`);
  }
});

test('features/README links every feature file and no dead link', () => {
  const readme = fs.readFileSync(path.join(featuresDir, 'README.md'), 'utf8');
  const linked = [...readme.matchAll(/\]\(\.\/([a-z0-9-]+\.md)\)/g)].map(m => m[1]).sort();
  assert.deepEqual(linked, featureFiles);
});

test('SKILL.md drive list matches control script scenarios', () => {
  const script = fs.readFileSync(path.join(skillDir, 'scripts/control-saasauto.mjs'), 'utf8');
  const inScript = [...new Set([...script.matchAll(/scenario === '([a-z-]+)'/g)].map(m => m[1]))].sort();
  const skill = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
  const inSkill = [...new Set([...skill.matchAll(/drive ([a-z-]+) --port/g)].map(m => m[1]))].sort();
  assert.deepEqual(inSkill, inScript);
});

test('SKILL.md keeps the DB-mode warning scripts cannot enforce', () => {
  const skill = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
  assert.match(skill, /DATABASE_URL/);
  assert.match(skill, /reset/i);
  assert.match(skill, /Enregistrement serveur impossible/);
});
