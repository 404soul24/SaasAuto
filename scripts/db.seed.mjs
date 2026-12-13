// Seed demo data on an EMPTY database (idempotent: no-op when rows exist).
import pg from 'pg';
import { seed } from '../src/lib/domain.ts';
import { ADVISORY_LOCK_KEY } from '../src/lib/db.ts';
import { insertStoreTx, isEmptyStore } from '../src/lib/store-server.ts';

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query('BEGIN');
  await client.query(`SELECT pg_advisory_xact_lock($1)`, [ADVISORY_LOCK_KEY]);
  if (!(await isEmptyStore(client))) {
    console.log('seed skipped: database not empty');
  } else {
    const s = seed();
    await insertStoreTx(client, s);
    console.log(`seeded: ${s.vehicles.length} vehicles, ${s.contracts.length} contracts, ${s.finances.length} finances`);
  }
  await client.query('COMMIT');
} catch (e) {
  await client.query('ROLLBACK').catch(() => {});
  throw e;
} finally {
  await client.end();
}
