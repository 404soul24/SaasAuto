-- 0001_init: hybrid-prime shape (measured in prototype, see .audit/postgres-migration.todo.md)
-- Core entities normalized; inspection payload is JSONB without photo dataUrls;
-- photos (data_url text) and signed history snapshots are their own tables.
CREATE TABLE vehicles(
  seq bigserial,
  id text PRIMARY KEY,
  immat text UNIQUE NOT NULL,
  marque text, modele text,
  annee text,
  echeances jsonb NOT NULL DEFAULT '{}'::jsonb,
  photo text
);
CREATE TABLE contracts(
  seq bigserial,
  id text PRIMARY KEY,
  vehicle_id text NOT NULL REFERENCES vehicles(id),
  client text, debut date, fin date, prix numeric
);
CREATE TABLE finances(
  seq bigserial,
  id text PRIMARY KEY,
  vehicle_id text NOT NULL REFERENCES vehicles(id),
  type text CHECK(type IN ('revenu','depense')), label text, amount numeric, date date
);
CREATE TABLE inspections(
  contract_id text NOT NULL REFERENCES contracts(id),
  kind text NOT NULL CHECK(kind IN ('remise','retour')),
  payload jsonb NOT NULL,
  PRIMARY KEY(contract_id, kind)
);
CREATE TABLE photos(
  id bigserial PRIMARY KEY,
  contract_id text NOT NULL, kind text NOT NULL, zone_id text NOT NULL,
  ts text, label text, data_url text,
  FOREIGN KEY(contract_id, kind) REFERENCES inspections(contract_id, kind) ON DELETE CASCADE
);
CREATE TABLE history(
  contract_id text NOT NULL, kind text NOT NULL, idx int NOT NULL, payload jsonb NOT NULL,
  PRIMARY KEY(contract_id, kind, idx),
  FOREIGN KEY(contract_id, kind) REFERENCES inspections(contract_id, kind) ON DELETE CASCADE
);
