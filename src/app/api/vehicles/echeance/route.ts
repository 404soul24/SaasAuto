import { NextResponse } from 'next/server';
import { withTx } from '@/lib/db';
import { withRoute } from '@/lib/http';
import { ECH_LABEL } from '@/lib/domain';

export const PATCH = withRoute(async (req: Request) => {
  const body = await req.json().catch(() => null);
  const { vehicleId, kind, iso } = body ?? {};
  if (typeof vehicleId !== 'string' || typeof kind !== 'string' || !Object.hasOwn(ECH_LABEL, kind) || typeof iso !== 'string') {
    return NextResponse.json({ error: 'payload invalide' }, { status: 400 });
  }
  const n = await withTx(async c => {
    const r = await c.query(
      `UPDATE vehicles SET echeances = echeances || jsonb_build_object($2::text,$3::text) WHERE id=$1`,
      [vehicleId, kind, iso],
    );
    return r.rowCount ?? 0;
  });
  if (n === 0) return NextResponse.json({ error: 'véhicule introuvable' }, { status: 404 });
  return NextResponse.json({ ok: true });
});
