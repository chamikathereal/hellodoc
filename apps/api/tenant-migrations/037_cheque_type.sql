-- Tenant schema v037 — Add cheque_type ('OPEN' | 'CROSSED') to cheques table.
-- OPEN = can be encashed directly; CROSSED = A/C payee, must be deposited into a bank account.

ALTER TABLE __SCHEMA__.cheques
  ADD COLUMN IF NOT EXISTS cheque_type TEXT NOT NULL DEFAULT 'CROSSED';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'cheques_cheque_type_chk'
      AND conrelid = '__SCHEMA__.cheques'::regclass
  ) THEN
    ALTER TABLE __SCHEMA__.cheques
      ADD CONSTRAINT cheques_cheque_type_chk
      CHECK (cheque_type IN ('OPEN', 'CROSSED'));
  END IF;
END $$;

INSERT INTO __SCHEMA__.schema_migration (version)
VALUES ('037_cheque_type')
ON CONFLICT (version) DO NOTHING;
