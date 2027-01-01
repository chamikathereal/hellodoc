-- Tenant schema v036 — Add Main Income (IN) and Main Expense (OUT) flags to finance_accounts.
-- Multiple bank accounts may be marked as Main Income and/or Main Expense.

ALTER TABLE __SCHEMA__.finance_accounts
  ADD COLUMN IF NOT EXISTS is_main_income BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_main_expense BOOLEAN NOT NULL DEFAULT FALSE;

INSERT INTO __SCHEMA__.schema_migration (version)
VALUES ('036_finance_account_in_out_flags')
ON CONFLICT (version) DO NOTHING;
