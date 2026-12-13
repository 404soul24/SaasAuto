import { NextResponse } from 'next/server';
import { withTx } from '@/lib/db';
import { withRoute } from '@/lib/http';
import { parseFinance } from '@/lib/repair';

export const POST = withRoute(async (req: Request) => {
  const body = await req.json().catch(() => null);
  const f = parseFinance(body?.finance);
  if (!f) return NextResponse.json({ error: 'écriture invalide' }, { status: 400 });
  const inserted = await withTx(async c => {
    const r = await c.query(
      `INSERT INTO finances(id,vehicle_id,type,label,amount,date) VALUES($1,$2,$3,$4,$5,$6::date) ON CONFLICT(id) DO NOTHING`,
      [f.id, f.vehicleId, f.type, f.label, f.amount, f.date || null],
    );
    return (r.rowCount ?? 0) > 0;
  });
  if (!inserted) return NextResponse.json({ error: 'id déjà utilisé' }, { status: 409 });
  return NextResponse.json({ ok: true }, { status: 201 });
});
