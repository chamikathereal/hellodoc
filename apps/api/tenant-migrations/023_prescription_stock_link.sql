-- Tenant schema v023 — Link prescription_items optionally to clinic stock_items for POS dispensing.

ALTER TABLE __SCHEMA__.prescription_items
  ADD COLUMN IF NOT EXISTS stock_item_id UUID NULL REFERENCES __SCHEMA__.stock_items(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS prescription_items_stock_item_idx
  ON __SCHEMA__.prescription_items (stock_item_id)
  WHERE stock_item_id IS NOT NULL;

INSERT INTO __SCHEMA__.schema_migration (version)
VALUES ('023_prescription_stock_link')
ON CONFLICT (version) DO NOTHING;
