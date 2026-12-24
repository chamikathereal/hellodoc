-- Tenant schema v028 — Allow anonymous/OTC walk-in invoices without a registered patient record.
-- Non-WALK_IN invoices (RECEPTION, PRESCRIPTION) still require a registered patient_id.

ALTER TABLE __SCHEMA__.invoices
  ALTER COLUMN patient_id DROP NOT NULL;

ALTER TABLE __SCHEMA__.invoices
  ADD COLUMN IF NOT EXISTS customer_name TEXT NULL;

ALTER TABLE __SCHEMA__.invoices
  DROP CONSTRAINT IF EXISTS invoices_walkin_patient_chk;

ALTER TABLE __SCHEMA__.invoices
  ADD CONSTRAINT invoices_walkin_patient_chk
  CHECK (patient_id IS NOT NULL OR invoice_type = 'WALK_IN');

INSERT INTO __SCHEMA__.schema_migration (version)
VALUES ('028_walkin_nullable_patient')
ON CONFLICT (version) DO NOTHING;
