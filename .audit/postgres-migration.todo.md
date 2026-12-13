# Postgres as system of record — goal
Make PostgreSQL the system of record instead of localStorage. Stop at decision gate (Step 3) before implementing.

- [x] Step 1 inventoried: store.tsx, domain.ts, all useStore() callers, tests
- [x] Step 1 measured seed exact; NO real dump found (repo/Downloads/Desktop) — synthetic 20x flagged
- [x] Step 2 shapes: blob vs hybrid vs normalized vs hybrid-prime on throwaway Postgres 127.0.0.1:55432
- [x] Step 2 ORMs: raw pg vs Drizzle vs Prisma 7 (Prisma 8 RC failed prototype)
- [x] Step 3 gate answered: no-auth local/demo + guarded reset, local Postgres, fetch-on-load+write-through, photos as text column
- [x] Implemented: db/migrations 0001 up/down, src/lib/db.ts + store-server.ts + repair.ts, 8 Route Handlers, store.tsx write-through (useStore API unchanged), scripts, test/verify-db.mjs, e2e truncate, README
- [x] Proved: test:db 16 checks, npm test 9/9, lint clean, build green, e2e ALL PASS on Postgres, browser writes visible in PG (ZZ-999-ZZ, net 760, signed), client bundle has no credentials (only env-var name in error copy)
- [ ] OPEN needs user: real localStorage dump (for true Step-1 numbers); problem #1/#2/#3 list (typed option chosen, no list supplied); .env.example is gitignored — force-add if wanted
