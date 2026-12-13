import { NextResponse } from 'next/server';
import { withTx } from '@/lib/db';
import { withRoute } from '@/lib/http';
import { emptyInsp } from '@/lib/domain';
import { parseContract } from '@/lib/repair';

/** Contract + its two empty inspections insert atomically (no orphan inspections). */
export const POST = withRoute(async (req: Request) => {
  const body = await req.json().catch(() => null);
  const ct = parseContract(body?.contract);
  if (!ct) return NextResponse.json({ error: 'contrat invalide' }, { status: 400 });
  const inserted = await withTx(async c => {
    const r = await c.query(
      `INSERT INTO contracts(id,vehicle_id,client,debut,fin,prix) VALUES($1,$2,$3,$4::date,$5::date,$6) ON CONFLICT(id) DO NOTHING`,
      [ct.id, ct.vehicleId, ct.client, ct.debut || null, ct.fin || null, ct.prix],
    );
    if ((r.rowCount ?? 0) === 0) return false;
    for (const kind of ['remise', 'retour'] as const) {
      await c.query(
        `INSERT INTO inspections(contract_id,kind,payload) VALUES($1,$2,$3) ON CONFLICT(contract_id,kind) DO NOTHING`,
        [ct.id, kind, JSON.stringify(emptyInsp())],
      );
    }
    return true;
  });
  if (!inserted) return NextResponse.json({ error: 'id déjà utilisé' }, { status: 409 });
  return NextResponse.json({ ok: true }, { status: 201 });
});
