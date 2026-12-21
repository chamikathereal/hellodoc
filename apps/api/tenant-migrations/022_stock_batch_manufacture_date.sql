-- Tenant schema v022 — Add manufacture_date to grn_items and stock_batches.

ALTER TABLE __SCHEMA__.grn_items
  ADD COLUMN IF NOT EXISTS manufacture_date DATE NULL;

ALTER TABLE __SCHEMA__.stock_batches
  ADD COLUMN IF NOT EXISTS manufacture_date DATE NULL;

INSERT INTO __SCHEMA__.schema_migration (version)
VALUES ('022_stock_batch_manufacture_date')
ON CONFLICT (version) DO NOTHING;
