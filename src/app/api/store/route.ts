import { NextResponse } from 'next/server';
import { getPool } from '@/lib/db';
import { withRoute } from '@/lib/http';
import { isEmptyStore, loadStore } from '@/lib/store-server';

export const GET = withRoute(async () => {
  const c = await getPool().connect();
  try {
    const empty = await isEmptyStore(c);
    const data = empty ? null : await loadStore(c);
    return NextResponse.json({ empty, data });
  } finally { c.release(); }
});
