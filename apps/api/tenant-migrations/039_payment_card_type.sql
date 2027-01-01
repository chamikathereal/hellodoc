-- Tenant schema v039 — Add optional card_type ('VISA' | 'MASTER' | 'AMEX' | 'OTHER') to payments table.

ALTER TABLE __SCHEMA__.payments
  ADD COLUMN IF NOT EXISTS card_type TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'payments_card_type_chk'
      AND conrelid = '__SCHEMA__.payments'::regclass
  ) THEN
    ALTER TABLE __SCHEMA__.payments
      ADD CONSTRAINT payments_card_type_chk
      CHECK (card_type IS NULL OR card_type IN ('VISA', 'MASTER', 'AMEX', 'OTHER'));
  END IF;
END $$;

INSERT INTO __SCHEMA__.schema_migration (version)
VALUES ('039_payment_card_type')
ON CONFLICT (version) DO NOTHING;
