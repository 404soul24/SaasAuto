import { NextResponse } from 'next/server';
import { withTx } from '@/lib/db';
import { withRoute } from '@/lib/http';
import { upsertInspectionTx } from '@/lib/store-server';

export const PUT = withRoute(async (req: Request) => {
  const body = await req.json().catch(() => null);
  const contractId = body?.contractId, kind = body?.kind;
  if (typeof contractId !== 'string' || (kind !== 'remise' && kind !== 'retour')) {
    return NextResponse.json({ error: 'contractId/kind invalides' }, { status: 400 });
  }
  await withTx(async c => { await upsertInspectionTx(c, contractId, kind, body.inspection); });
  return NextResponse.json({ ok: true });
});
