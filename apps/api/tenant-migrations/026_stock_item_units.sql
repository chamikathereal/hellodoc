-- Tenant schema v026 — Multi-level packaging units (e.g. Tablet -> Card -> Box) and invoice unit audit.
-- All stock_items, stock_batches, and stock_ledger quantities remain in the smallest Base Unit (measurement_type).

CREATE TABLE IF NOT EXISTS __SCHEMA__.stock_item_units (
  id UUID PRIMARY KEY,
  stock_item_id UUID NOT NULL REFERENCES __SCHEMA__.stock_items(id) ON DELETE CASCADE,
  unit_name TEXT NOT NULL,
  conversion_factor NUMERIC(14,2) NOT NULL CHECK (conversion_factor > 0),
  selling_price NUMERIC(14,2) NULL CHECK (selling_price IS NULL OR selling_price >= 0),
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (stock_item_id, unit_name)
);

CREATE INDEX IF NOT EXISTS idx_stock_item_units_item
  ON __SCHEMA__.stock_item_units (stock_item_id, sort_order);

INSERT INTO __SCHEMA__.stock_item_units (id, stock_item_id, unit_name, conversion_factor, selling_price, sort_order)
SELECT
  (
    substr(md5(si.id::text || ':' || si.pack_unit), 1, 8) || '-' ||
    substr(md5(si.id::text || ':' || si.pack_unit), 9, 4) || '-' ||
    substr(md5(si.id::text || ':' || si.pack_unit), 13, 4) || '-' ||
    substr(md5(si.id::text || ':' || si.pack_unit), 17, 4) || '-' ||
    substr(md5(si.id::text || ':' || si.pack_unit), 21, 12)
  )::uuid,
  si.id,
  si.pack_unit,
  si.units_per_pack,
  NULL,
  0
FROM __SCHEMA__.stock_items si
WHERE si.pack_unit IS NOT NULL
  AND BTRIM(si.pack_unit) <> ''
  AND si.units_per_pack > 1
ON CONFLICT (stock_item_id, unit_name) DO NOTHING;

ALTER TABLE __SCHEMA__.invoice_items
  ADD COLUMN IF NOT EXISTS entered_unit TEXT NULL,
  ADD COLUMN IF NOT EXISTS entered_quantity NUMERIC(14,2) NULL,
  ADD COLUMN IF NOT EXISTS conversion_factor NUMERIC(14,2) NOT NULL DEFAULT 1;

INSERT INTO __SCHEMA__.schema_migration (version)
VALUES ('026_stock_item_units')
ON CONFLICT (version) DO NOTHING;
