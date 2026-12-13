import { NextResponse } from 'next/server';
import { withTx } from '@/lib/db';
import { withRoute } from '@/lib/http';
import { parseVehicle } from '@/lib/repair';

export const POST = withRoute(async (req: Request) => {
  const body = await req.json().catch(() => null);
  const v = parseVehicle(body?.vehicle);
  if (!v) return NextResponse.json({ error: 'véhicule invalide' }, { status: 400 });
  const inserted = await withTx(async c => {
    const r = await c.query(
      `INSERT INTO vehicles(id,immat,marque,modele,annee,echeances,photo) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(id) DO NOTHING`,
      [v.id, v.immat, v.marque, v.modele, String(v.annee ?? ''), JSON.stringify(v.echeances), v.photo ?? null],
    );
    return (r.rowCount ?? 0) > 0;
  });
  if (!inserted) return NextResponse.json({ error: 'id déjà utilisé' }, { status: 409 });
  return NextResponse.json({ ok: true }, { status: 201 });
});
