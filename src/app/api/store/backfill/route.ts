import { NextResponse } from 'next/server';
import { ADVISORY_LOCK_KEY, withTx } from '@/lib/db';
import { withRoute } from '@/lib/http';
import { repairStore } from '@/lib/repair';
import { insertStoreTx, isEmptyStore, loadStore } from '@/lib/store-server';

/** Idempotent backfill: inserts only into an empty DB, under an advisory lock. */
export const POST = withRoute(async (req: Request) => {
  const body = await req.json().catch(() => null);
  const repaired = repairStore(body?.data);
  if (!repaired) return NextResponse.json({ error: 'payload invalide' }, { status: 400 });
  const result = await withTx(async c => {
    await c.query(`SELECT pg_advisory_xact_lock($1)`, [ADVISORY_LOCK_KEY]);
    const empty = await isEmptyStore(c);
    if (empty) await insertStoreTx(c, repaired);
    return { inserted: empty, data: await loadStore(c) };
  });
  return NextResponse.json(result);
});
