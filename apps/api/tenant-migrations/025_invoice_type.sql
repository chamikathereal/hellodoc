-- Tenant schema v025 — Invoice type separation (RECEPTION, PRESCRIPTION, WALK_IN) for dedicated Pharmacy & Lab POS.
-- Replaces single-open-invoice-per-appointment index with per-(appointment_id, invoice_type) uniqueness.

ALTER TABLE __SCHEMA__.invoices
  ADD COLUMN IF NOT EXISTS invoice_type TEXT NOT NULL DEFAULT 'WALK_IN';

ALTER TABLE __SCHEMA__.invoices
  DROP CONSTRAINT IF EXISTS invoices_type_chk;

ALTER TABLE __SCHEMA__.invoices
  ADD CONSTRAINT invoices_type_chk
  CHECK (invoice_type IN ('RECEPTION', 'PRESCRIPTION', 'WALK_IN'));

DROP INDEX IF EXISTS __SCHEMA__.invoices_one_open_per_appointment;

CREATE UNIQUE INDEX IF NOT EXISTS invoices_one_open_per_appointment_type
  ON __SCHEMA__.invoices (appointment_id, invoice_type)
  WHERE appointment_id IS NOT NULL AND status <> 'VOIDED';

INSERT INTO __SCHEMA__.schema_migration (version)
VALUES ('025_invoice_type')
ON CONFLICT (version) DO NOTHING;
