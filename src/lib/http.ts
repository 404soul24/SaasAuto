import { NextResponse } from 'next/server';

/** Shared route envelope: pg/driver details are logged server-side, never returned to callers. */
export function withRoute<T extends unknown[]>(
  handler: (...args: T) => Promise<NextResponse>,
): (...args: T) => Promise<NextResponse> {
  return async (...args: T) => {
    try {
      return await handler(...args);
    } catch (e) {
      console.error('route error', e);
      return NextResponse.json({ error: 'Erreur serveur interne' }, { status: 500 });
    }
  };
}
