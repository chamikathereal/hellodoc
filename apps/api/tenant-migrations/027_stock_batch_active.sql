-- Tenant schema v027 — Allow deactivating / activating individual stock batches.

ALTER TABLE __SCHEMA__.stock_batches
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;

INSERT INTO __SCHEMA__.schema_migration (version)
VALUES ('027_stock_batch_active')
ON CONFLICT (version) DO NOTHING;
