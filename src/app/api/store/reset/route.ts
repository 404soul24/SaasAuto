import { NextResponse } from 'next/server';
import { ADVISORY_LOCK_KEY, resetAllowed, withTx } from '@/lib/db';
import { withRoute } from '@/lib/http';
import { seed } from '@/lib/domain';
import { insertStoreTx, loadStore, truncateAllTx } from '@/lib/store-server';

/** Guarded demo reset: refused unless ALLOW_RESET=1 and DB name has no 'prod'. */
export const POST = withRoute(async () => {
  if (!resetAllowed()) {
    return NextResponse.json({ error: 'Réinitialisation refusée sur ce serveur (ALLOW_RESET/production).' }, { status: 403 });
  }
  const data = await withTx(async c => {
    await c.query(`SELECT pg_advisory_xact_lock($1)`, [ADVISORY_LOCK_KEY]);
    await truncateAllTx(c);
    await insertStoreTx(c, seed());
    return loadStore(c);
  });
  return NextResponse.json({ data });
});
