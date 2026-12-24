-- Tenant schema v024 — Unit-wise stock conversion (per-item pack unit & GRN unit audit).
-- Base/dispense unit stays in stock_items.measurement_type; all stock quantities and prices remain in base units.

ALTER TABLE __SCHEMA__.stock_items
  ADD COLUMN IF NOT EXISTS pack_unit TEXT NULL,
  ADD COLUMN IF NOT EXISTS units_per_pack NUMERIC(14,2) NOT NULL DEFAULT 1;

ALTER TABLE __SCHEMA__.stock_items
  DROP CONSTRAINT IF EXISTS stock_items_units_per_pack_chk;

ALTER TABLE __SCHEMA__.stock_items
  ADD CONSTRAINT stock_items_units_per_pack_chk CHECK (units_per_pack > 0);

ALTER TABLE __SCHEMA__.grn_items
  ADD COLUMN IF NOT EXISTS entered_unit TEXT NULL,
  ADD COLUMN IF NOT EXISTS entered_quantity NUMERIC(14,2) NULL,
  ADD COLUMN IF NOT EXISTS conversion_factor NUMERIC(14,2) NOT NULL DEFAULT 1;

ALTER TABLE __SCHEMA__.grn_items
  DROP CONSTRAINT IF EXISTS grn_items_conversion_factor_chk;

ALTER TABLE __SCHEMA__.grn_items
  ADD CONSTRAINT grn_items_conversion_factor_chk CHECK (conversion_factor > 0);

INSERT INTO __SCHEMA__.schema_migration (version)
VALUES ('024_unit_wise_stock')
ON CONFLICT (version) DO NOTHING;
