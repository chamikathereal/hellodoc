# Daily Cash Book Implementation Plan

> Reference design adapted for **HelloDoc** inside the existing **Finance** section (`clinic-finance` + `clinic-billing`).
> **Scope Note:** Petty Cash (**Add Deposit / Add Expense**) is explicitly **excluded** from this plan. Cash outflows shown in KPI/reconciliation summaries should only pull from existing `finance_transactions` rows recorded against the selected cash drawer (e.g., `SUPPLIER_PAYMENT`, `DOCTOR_PAYOUT`, `LAB_EXPENSE`, `REFUND`), with no new petty cash UI or endpoints.

---

## 1. Navigation & Placement (Inside Finance)

Add a **Daily Cash Book** tab inside the existing Finance sub-navigation (`apps/web/src/features/finance/finance-sub-nav.tsx`), keeping all cash/bank tools together:

- **Tab label:** `Daily Cash Book`
- **Route:** `/finance/cash-book` (registered in `apps/web/src/App.tsx` under `/finance/*`)
- **Sidebar:** Highlighted under the existing `Cash & Banks` section (`apps/web/src/components/app-sidebar.tsx`)
- **Page file:** `apps/web/src/pages/finance-cash-book-page.tsx`
- Existing tabs remain unchanged:
  - `Cash Drawer` (`/finance/cash-drawer`) — date-range ledger & reconciliation history
  - `Banks` (`/finance/banks`) — bank balances, cash flow & OD
  - `Money Ledger` (`/finance/ledger`) — unified transactions ledger

---

## 2. Feature Mapping (Reference → HelloDoc)

| Reference Section | HelloDoc Adaptation |
| --- | --- |
| Branch selector | Active **Cash Account / Drawer** selector (`finance_accounts` where `account_type = 'CASH'`, shown when multiple active drawers exist) |
| Date controls (`<`, `>`, Date, `Today`) | Selected day (`YYYY-MM-DD`, `Asia/Colombo` timezone) |
| Drawer status badge | `Drawer open` / `Drawer closed` |
| `VEHICLE NO.` column | **Patient Phone / Visit Ref** (or Invoice ref) |
| `CUSTOMER NAME` column | **Patient Name** |
| `Cash Bills` | Payments on selected date with method `CASH` |
| `Card Bills` | Payments on selected date with method `CARD` (+ optional card type badge e.g. `Visa`, `Master`, `Amex`, and bank account) |
| `Bank Bills` | Payments on selected date with method `BANK_TRANSFER` (+ bank account) |
| `Cheque Bills` | Cheques received, cleared, or bounced on selected date (`cheques` table) with footer totals: Received / Cleared as cash / Cleared to bank / Pending clearance |
| `Settled Previous Bills` | Payments collected **today** against invoices issued **before today** (+ shortcut button `Settle Patient Outstanding` linking to outstanding/invoices) |
| `New Credit Bills` | Invoices issued **today** with remaining balance due `> 0` |
| `Closing Cash Balance` | Sri Lankan Rupee (LKR) denomination counter (`5,000`, `2,000`, `1,000`, `500`, `100`, `50`, `20`) with auto-calculated subtotals & `PHYSICAL CLOSING BALANCE` |
| `Cash Reconciliation Summary` | Matrix (`Opening Balance`, `Sales Revenue`, `Old Credit Collected`, `Cash Outflows / Expenses`, `NET TOTAL`) across `Cash`, `Card`, `Bank Transfer`, `Cheque`, `Credit`, `Total` + `Expected cash in till`, `Physical closing balance`, `Excess / Shortage` |

---

## 3. Database Changes (Minimal & Safe)

Reuse existing tables:
- `finance_accounts`
- `finance_transactions`
- `finance_cash_counts`
- `cheques`
- Billing invoices & payments tables

### New Table: `finance_cash_book_closings`
One record per cash drawer per day (tenant schema):

```sql
CREATE TABLE IF NOT EXISTS finance_cash_book_closings (
  id                       UUID PRIMARY KEY,
  account_id               UUID NOT NULL REFERENCES finance_accounts(id),
  book_date                DATE NOT NULL,
  status                   TEXT NOT NULL CHECK (status IN ('OPEN', 'CLOSED')) DEFAULT 'OPEN',
  opening_float            NUMERIC(14,2) NOT NULL DEFAULT 0,
  expected_cash            NUMERIC(14,2) NOT NULL DEFAULT 0,
  physical_closing_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  variance                 NUMERIC(14,2) NOT NULL DEFAULT 0,
  denominations            JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes                    TEXT,
  closed_by                TEXT,
  closed_at                TIMESTAMPTZ,
  reopened_by              TEXT,
  reopened_at              TIMESTAMPTZ,
  reopen_reason            TEXT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (account_id, book_date)
);
```

### Optional Addition (Phase 1 or Phase 2)
- If `VISA` / `MASTER` / `AMEX` sub-rows are required under `Card`, add an optional `card_type` column (`'VISA' | 'MASTER' | 'AMEX' | 'OTHER'`) to invoice payment lines. Otherwise, display a single `CARD` row initially.

---

## 4. Backend API Endpoints

Add under `FinanceController` (`apps/api/src/clinic-finance/finance.controller.ts`), prefix `/clinic/finance/cash-book`:

### 4.1 `GET /clinic/finance/cash-book?date=YYYY-MM-DD&accountId=<uuid>`
- Roles: `clinic_manager`, `clinic_cashier`
- Timezone: `Asia/Colombo`
- Returns:
  - `date`, `account` (active cash drawer info)
  - `status`: `'OPEN' | 'CLOSED'`
  - `closing`: closing record if closed (includes `denominations`, `closedBy`, `closedAt`, `notes`)
  - `summary`:
    - `cashInDrawer` (physical if closed, otherwise expected)
    - `openingFloat` (carried from previous day closing balance / computed opening balance before `00:00` of `date`)
    - `cashOutflows` (sum of `DEBIT` transactions from this cash drawer on `date` from `finance_transactions`)
    - `netReceived` (cash + bank + card + cleared cheques − cash outflows)
  - `salesSummary`:
    - `cash`, `card` (optional `visa`, `master`, `amex`), `bankTransfer`, `cheque`, `credit`, `totalSale`
  - `cashBills[]`
  - `cardBills[]`
  - `bankBills[]`
  - `chequeBills[]` + `{ received, clearedAsCash, clearedToBank, pendingClearance }`
  - `settledPreviousBills[]` (invoice date `< date` and payment date `= date`)
  - `newCreditBills[]` (invoice date `= date` and balance due `> 0`)
  - `reconciliation`:
    - Rows: `openingBalance`, `salesRevenue`, `oldCreditCollected`, `cashOutflows`, `netTotal`
    - Columns: `cash`, `card`, `bankTransfer`, `cheque`, `credit`, `total`
    - Totals: `expectedCashInTill`, `physicalClosingBalance`, `variance` (`> 0` Excess, `< 0` Shortage, `0` Matched)

### 4.2 `POST /clinic/finance/cash-book/close`
- Roles: `clinic_manager` (and `clinic_cashier` if enabled for clinic policy)
- Body: `{ accountId, date, denominations: Record<string, number>, notes?: string }`
- Behavior:
  1. Recompute `opening_float`, `expected_cash`, and `physical_closing_balance` **server-side** from the denomination counts (`5000, 2000, 1000, 500, 100, 50, 20`).
  2. Upsert `finance_cash_book_closings` with `status = 'CLOSED'`, `closed_by`, `closed_at`.
  3. Also insert a record into `finance_cash_counts` so the existing **Cash Drawer → Count History** tab stays automatically in sync.

### 4.3 `POST /clinic/finance/cash-book/reopen`
- Roles: `clinic_manager` only
- Body: `{ accountId, date, reason?: string }`
- Behavior: Sets `status = 'OPEN'` and records `reopened_by`, `reopened_at`, `reopen_reason` for auditability.

### 4.4 `GET /clinic/finance/cash-book/export` *(Optional Phase 2)*
- Export day's summary as CSV / print-friendly PDF report.

---

## 5. Frontend UI Layout (Top → Bottom)

1. **`FinanceSubNav`** — `Daily Cash Book` | `Cash Drawer` | `Banks` | `Money Ledger`
2. **Header Bar**
   - Title: `Daily Cash Book` + short subtitle (`Open, reconcile, and close the cash drawer for the selected day.`)
   - Controls: `<`, `>`, date picker, `Today` button, status badge (`Drawer open` / `Drawer closed`), `Export` dropdown (Phase 2), `Close Drawer` button (or `Reopen Cash Book` for managers when closed)
   - Cash drawer selector (if multiple active cash accounts exist)
3. **Top KPI Row (4 Cards)**
   - `Cash in Drawer` (counted vs expected)
   - `Opening Float` (from previous day)
   - `Cash Outflows` (existing drawer debits on selected date)
   - `Net Received` (cash, card, bank & cleared cheques after outflows)
   - Below cards: Cashier info bar + lock banner when closed (`Drawer closed on ... This day's cash book is locked.`)
4. **Daily Sales Summary Table**
   - Grouped columns: `CASH` | `BANK / CARD` (`VISA`, `MASTER`, `AMEX` optional, `BANK TRANSFER`, `CHEQUE`) | `CREDIT BILLS` | `TOTAL SALE`
5. **Transaction Breakdown Sections**
   - `Cash Bills` (Invoice No, Patient Phone/Ref, Patient Name, Amount + Total)
   - `Card Bills` (Invoice No, Patient Phone/Ref, Patient Name, Card Type, Bank Account, Amount + Total)
   - `Bank Bills` (Invoice No, Patient Phone/Ref, Patient Name, Bank Account, Amount + Total)
   - `Cheque Bills` (note: *"A cheque is a sale on the day it is received. It becomes cash or bank money on the day it clears."* + footer totals)
   - `Settled Previous Bills` (Invoice No, Patient Phone/Ref, Patient Name, Amount, Payment Method, Cheque No, Bank Account + `Settle Patient Outstanding` shortcut)
   - `New Credit Bills` (Invoice No, Patient Phone/Ref, Patient Name, Credit Amount + Total)
6. **Closing Cash Balance (Denomination Counter)**
   - Table rows: `5,000`, `2,000`, `1,000`, `500`, `100`, `50`, `20`
   - Editable `Count` input per row (read-only when day is closed) → live `Subtotal (LKR)`
   - Highlighted footer: `TOTAL` / `PHYSICAL CLOSING BALANCE`
7. **Cash Reconciliation Summary**
   - Matrix table: `Opening Balance`, `Sales Revenue`, `Old Credit Collected`, `Cash Outflows`, `NET TOTAL`
   - Columns: `Cash (LKR)`, `Card (LKR)`, `Bank Transfer (LKR)`, `Cheque (LKR)`, `Credit (LKR)`, `Total (LKR)`
   - Bottom 3 summary tiles: `Expected cash in till (LKR)` | `Physical closing balance (LKR)` | `Excess / Shortage (LKR)`

---

## 6. Recommended Implementation Order

1. **DB Migration & DTOs** — Add `finance_cash_book_closings` table to tenant provisioning/migration and add DTOs in `apps/api/src/clinic-finance/dto/finance.dto.ts`.
2. **Backend Service** — Implement `getDailyCashBook`, `closeCashBook`, and `reopenCashBook` inside `clinic-finance` (aggregating billing invoices/payments, cheques, and existing `finance_transactions`).
3. **Controller Routes** — Expose `GET /cash-book`, `POST /cash-book/close`, `POST /cash-book/reopen`.
4. **Frontend API & Navigation** — Add hooks in `apps/web/src/features/finance/finance-api.ts`, add tab in `finance-sub-nav.tsx`, add route in `App.tsx` and active match in `app-sidebar.tsx`.
5. **Frontend Page & Components** — Build `finance-cash-book-page.tsx` with modular components:
   - `cash-book-sales-summary.tsx`
   - `cash-book-bill-tables.tsx`
   - `cash-book-denomination-counter.tsx`
   - `cash-book-reconciliation.tsx`
6. **Export (Phase 2)** — Add print / PDF / CSV export of the closed day's summary.

---

## 7. Open Decisions Before Coding

- Should `card_type` (`VISA`, `MASTER`, `AMEX`) be added to payment lines now, or start with a single `CARD` row?
- Can `clinic_cashier` close the drawer, or only `clinic_manager`? (Reopen should always remain `clinic_manager` only.)
- Should `10`, `5`, `2`, `1` LKR coin rows be included in the denomination counter or only notes (`5,000` to `20`)?
