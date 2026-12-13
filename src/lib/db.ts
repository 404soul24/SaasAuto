import pg from 'pg';

// Server-only DB access. Never import from a client component: DATABASE_URL
// must stay on the server (Route Handlers read it at request time).
const g = globalThis as unknown as { __saasPool?: pg.Pool };

export function getPool(): pg.Pool {
  if (typeof window !== 'undefined') throw new Error('db.ts is server-only');
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL manquant — définissez-le (voir .env.example)');
  g.__saasPool ??= new pg.Pool({ connectionString: url });
  return g.__saasPool;
}

export async function withTx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await getPool().connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Single advisory-lock key serializing backfill/reset/seed. */
export const ADVISORY_LOCK_KEY = 424242;

/** Database name from a connection URL, or '' when unparseable/pathless. */
export function dbNameFromUrl(url: string | undefined): string {
  if (!url) return '';
  try {
    const name = decodeURIComponent(new URL(url).pathname).replace(/^\//, '');
    return name.includes('/') ? '' : name;
  } catch { return ''; }
}

/** Reset gate (product decision: no auth yet, local/demo only). Both conditions must hold. */
export function resetAllowed(): boolean {
  if (process.env.ALLOW_RESET !== '1') return false;
  const dbName = dbNameFromUrl(process.env.DATABASE_URL);
  return dbName !== '' && !/prod/i.test(dbName);
}

/** Destructive test gate (e2e truncate): ALLOW_RESET=1 AND a clearly disposable DB name. */
export function destructiveDbAllowed(url: string | undefined): boolean {
  if (process.env.ALLOW_RESET !== '1') return false;
  const dbName = dbNameFromUrl(url);
  return /(_e2e|_test|_verify)$/i.test(dbName) && !/prod/i.test(dbName);
}
