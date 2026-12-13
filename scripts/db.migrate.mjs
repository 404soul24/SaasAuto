// Versioned migrations: node scripts/db.migrate.mjs up|down
// Each migration is a pair db/migrations/<version>_<name>.up.sql / .down.sql,
// applied in filename order inside a transaction, tracked in schema_migrations.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'migrations');

export async function ensureMigrationsTable(c) {
  await c.query(`CREATE TABLE IF NOT EXISTS schema_migrations(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
}

export async function runMigrations(c, direction) {
  await ensureMigrationsTable(c);
  const files = fs.readdirSync(dir);
  const ups = files.filter(f => f.endsWith('.up.sql')).sort();
  const applied = (await c.query(`SELECT version FROM schema_migrations ORDER BY version`)).rows.map(r => r.version);
  if (direction === 'up') {
    for (const f of ups) {
      const version = f.replace(/\.up\.sql$/, '');
      if (applied.includes(version)) continue;
      await c.query('BEGIN');
      try {
        await c.query(fs.readFileSync(path.join(dir, f), 'utf8'));
        await c.query(`INSERT INTO schema_migrations(version) VALUES($1)`, [version]);
        await c.query('COMMIT');
        console.log('applied', version);
      } catch (e) { await c.query('ROLLBACK'); throw e; }
    }
  } else {
    // Down reverts ONE step (the latest applied migration) — never everything at once.
    const version = applied[applied.length - 1];
    if (version) {
      const f = files.find(x => x === `${version}.down.sql`);
      if (!f) throw new Error(`missing down file for ${version}`);
      await c.query('BEGIN');
      try {
        await c.query(fs.readFileSync(path.join(dir, f), 'utf8'));
        await c.query(`DELETE FROM schema_migrations WHERE version=$1`, [version]);
        await c.query('COMMIT');
        console.log('reverted', version);
      } catch (e) { await c.query('ROLLBACK'); throw e; }
    }
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const direction = process.argv[2];
  if (direction !== 'up' && direction !== 'down') {
    console.error('usage: node scripts/db.migrate.mjs up|down');
    process.exit(2);
  }
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try { await runMigrations(client, direction); }
  finally { await client.end(); }
}
