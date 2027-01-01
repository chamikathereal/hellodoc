-- Tenant schema v038 — Daily Cash Book closing/reconciliation snapshots.
-- Additive table: does not modify any existing finance or billing tables.

CREATE TABLE IF NOT EXISTS __SCHEMA__.finance_cash_book_closings (
  id                       UUID PRIMARY KEY,
  account_id               UUID NOT NULL REFERENCES __SCHEMA__.finance_accounts(id),
  book_date                DATE NOT NULL,
  status                   TEXT NOT NULL DEFAULT 'OPEN',
  opening_float            NUMERIC(14,2) NOT NULL DEFAULT 0,
  expected_cash            NUMERIC(14,2) NOT NULL DEFAULT 0,
  physical_closing_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  variance                 NUMERIC(14,2) NOT NULL DEFAULT 0,
  denominations            JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes                    TEXT NULL,
  closed_by                UUID NULL,
  closed_at                TIMESTAMPTZ NULL,
  reopened_by              UUID NULL,
  reopened_at              TIMESTAMPTZ NULL,
  reopen_reason            TEXT NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT finance_cash_book_closings_status_chk CHECK (status IN ('OPEN', 'CLOSED')),
  CONSTRAINT finance_cash_book_closings_unique_day UNIQUE (account_id, book_date)
);

CREATE INDEX IF NOT EXISTS finance_cash_book_closings_date_idx
  ON __SCHEMA__.finance_cash_book_closings (book_date DESC);

INSERT INTO __SCHEMA__.schema_migration (version)
VALUES ('038_finance_cash_book_closings')
ON CONFLICT (version) DO NOTHING;
