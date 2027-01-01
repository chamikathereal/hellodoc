import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { ClinicContext } from '../clinic-context/clinic-context.service.js';
import { TenantSqlClient } from '../tenant-provisioning/tenant-sql.client.js';
import {
  CASH_BOOK_DENOMINATIONS,
  type CashBookQueryDto,
  type CloseCashBookDto,
  type ReopenCashBookDto,
} from './dto/finance.dto.js';

const TZ = 'Asia/Colombo';

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function toNum(value: string | number | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? round2(n) : 0;
}

function todayColombo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
}

function normalizeDenominations(input: Record<string, unknown> | null | undefined): {
  counts: Record<string, number>;
  total: number;
} {
  const counts: Record<string, number> = {};
  let total = 0;

  for (const denom of CASH_BOOK_DENOMINATIONS) {
    const key = String(denom);
    const raw = input?.[key];
    const num = raw === undefined || raw === null || raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(num) || num < 0 || !Number.isInteger(num)) {
      throw new BadRequestException(`Invalid count for LKR ${denom} note. Must be a non-negative integer.`);
    }
    counts[key] = num;
    total += denom * num;
  }

  return { counts, total: round2(total) };
}

function normalizeStoredDenominations(input: Record<string, unknown> | null | undefined): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const denom of CASH_BOOK_DENOMINATIONS) {
    const key = String(denom);
    const raw = Number(input?.[key] ?? 0);
    counts[key] = Number.isFinite(raw) && raw >= 0 ? Math.trunc(raw) : 0;
  }
  return counts;
}

type CashAccountRow = {
  id: string;
  name: string;
  opening_balance: string;
  is_default: boolean;
  active: boolean;
};

type ClosingRow = {
  id: string;
  account_id: string;
  book_date: Date | string;
  status: 'OPEN' | 'CLOSED';
  opening_float: string;
  expected_cash: string;
  physical_closing_balance: string;
  variance: string;
  denominations: Record<string, unknown> | null;
  notes: string | null;
  closed_by: string | null;
  closed_at: Date | null;
  reopened_by: string | null;
  reopened_at: Date | null;
  reopen_reason: string | null;
};

type PaymentRow = {
  id: string;
  payment_reference: string;
  receipt_number: string;
  invoice_id: string;
  invoice_number: string | null;
  invoice_type: string | null;
  invoice_date: string;
  patient_number: string | null;
  patient_name: string;
  method: 'CASH' | 'CARD_EXTERNAL' | 'BANK_TRANSFER';
  card_type: 'VISA' | 'MASTER' | 'AMEX' | 'OTHER' | null;
  account_id: string | null;
  account_name: string | null;
  account_number: string | null;
  bank_name: string | null;
  external_reference: string | null;
  amount: string;
  received_at: Date;
};

type CreditInvoiceRow = {
  id: string;
  invoice_number: string | null;
  invoice_type: string | null;
  patient_number: string | null;
  patient_name: string;
  invoice_total: string;
  paid_amount: string;
  credit_note_amount: string;
  balance_due: string;
  issued_at: Date;
};

type ChequeActivityRow = {
  id: string;
  cheque_number: string;
  party_name: string;
  bank_name: string;
  payable_date: Date | string;
  cheque_type: string;
  amount: string;
  status: 'IN_HAND' | 'DEPOSITED' | 'CLEARED' | 'BOUNCED';
  account_id: string | null;
  account_name: string | null;
  account_type: 'CASH' | 'BANK' | null;
  created_date: string;
  cleared_date: string | null;
  bounced_date: string | null;
};

type OutflowRow = {
  id: string;
  reference_no: string;
  tx_category: string;
  party_name: string | null;
  description: string;
  external_reference: string | null;
  amount: string;
  tx_date: Date;
};

type BankOutflowRow = OutflowRow & {
  account_id: string;
  account_name: string | null;
  bank_name: string | null;
  account_number: string | null;
};

function toDateOnly(value: Date | string | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 10);
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(value);
}

@Injectable()
export class FinanceCashBookService {
  constructor(private readonly sql: TenantSqlClient) { }

  private async resolveCashAccount(
    client: PoolClient,
    quotedSchema: string,
    accountId?: string,
  ): Promise<CashAccountRow> {
    if (accountId) {
      const res = await client.query<CashAccountRow>(
        `SELECT id, name, opening_balance::text, is_default, active
         FROM ${quotedSchema}.finance_accounts
         WHERE id = $1 AND account_type = 'CASH'`,
        [accountId],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Cash drawer account not found');
      }
      return res.rows[0];
    }

    const res = await client.query<CashAccountRow>(
      `SELECT id, name, opening_balance::text, is_default, active
       FROM ${quotedSchema}.finance_accounts
       WHERE account_type = 'CASH' AND active = TRUE
       ORDER BY is_default DESC, created_at ASC
       LIMIT 1`,
    );
    if (!res.rows[0]) {
      throw new NotFoundException('No active cash drawer account found');
    }
    return res.rows[0];
  }

  private async computeDayDrawerBalances(
    client: PoolClient,
    quotedSchema: string,
    account: CashAccountRow,
    bookDate: string,
  ): Promise<{
    openingFloat: number;
    dayCredits: number;
    dayDebits: number;
    expectedCash: number;
  }> {
    const priorRes = await client.query<{ delta: string }>(
      `SELECT COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount ELSE -amount END), 0)::numeric(14,2)::text AS delta
       FROM ${quotedSchema}.finance_transactions
       WHERE account_id = $1
         AND (tx_date AT TIME ZONE '${TZ}')::date < $2::date`,
      [account.id, bookDate],
    );
    const openingFloat = round2(toNum(account.opening_balance) + toNum(priorRes.rows[0]?.delta));

    const dayRes = await client.query<{ credits: string; debits: string }>(
      `SELECT
         COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount ELSE 0 END), 0)::numeric(14,2)::text AS credits,
         COALESCE(SUM(CASE WHEN direction = 'DEBIT' THEN amount ELSE 0 END), 0)::numeric(14,2)::text AS debits
       FROM ${quotedSchema}.finance_transactions
       WHERE account_id = $1
         AND (tx_date AT TIME ZONE '${TZ}')::date = $2::date`,
      [account.id, bookDate],
    );

    const dayCredits = toNum(dayRes.rows[0]?.credits);
    const dayDebits = toNum(dayRes.rows[0]?.debits);
    const expectedCash = round2(openingFloat + dayCredits - dayDebits);

    return { openingFloat, dayCredits, dayDebits, expectedCash };
  }

  async getDailyCashBook(ctx: ClinicContext, query: CashBookQueryDto) {
    const bookDate = (query.date ?? todayColombo()).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(bookDate)) {
      throw new BadRequestException('date must be in YYYY-MM-DD format');
    }

    return this.sql.withClient(async (client) => {
      const account = await this.resolveCashAccount(client, ctx.quotedSchema, query.accountId);

      // Drawer ledger balances (guaranteed to match Cash Drawer page to the exact cent).
      const { openingFloat, dayCredits, dayDebits, expectedCash } =
        await this.computeDayDrawerBalances(client, ctx.quotedSchema, account, bookDate);

      // Closing snapshot (if saved/locked for this day)
      const closingRes = await client.query<ClosingRow>(
        `SELECT id, account_id, book_date, status,
                opening_float::text, expected_cash::text,
                physical_closing_balance::text, variance::text,
                denominations, notes, closed_by, closed_at,
                reopened_by, reopened_at, reopen_reason
         FROM ${ctx.quotedSchema}.finance_cash_book_closings
         WHERE account_id = $1 AND book_date = $2::date`,
        [account.id, bookDate],
      );
      const closingRow = closingRes.rows[0] ?? null;
      const status: 'OPEN' | 'CLOSED' = closingRow?.status === 'CLOSED' ? 'CLOSED' : 'OPEN';

      // All recorded drawer outflows (DEBIT) on this day — replaces Petty Cash UI.
      const outflowsRes = await client.query<OutflowRow>(
        `SELECT id, reference_no, tx_category, party_name, description,
                external_reference, amount::text, tx_date
         FROM ${ctx.quotedSchema}.finance_transactions
         WHERE account_id = $1
           AND direction = 'DEBIT'
           AND (tx_date AT TIME ZONE '${TZ}')::date = $2::date
         ORDER BY tx_date ASC, created_at ASC`,
        [account.id, bookDate],
      );

      // Informational only: bank outflows (DEBIT) on this day (supplier/doctor bank transfers & cleared outgoing cheques).
      // Does NOT affect expected cash in till or cash drawer reconciliation.
      const bankOutflowsRes = await client.query<BankOutflowRow>(
        `SELECT t.id, t.reference_no, t.tx_category, t.party_name, t.description,
                t.external_reference, t.amount::text, t.tx_date,
                t.account_id, fa.name AS account_name, fa.bank_name, fa.account_number
         FROM ${ctx.quotedSchema}.finance_transactions t
         INNER JOIN ${ctx.quotedSchema}.finance_accounts fa ON fa.id = t.account_id
         WHERE fa.account_type = 'BANK'
           AND t.direction = 'DEBIT'
           AND (t.tx_date AT TIME ZONE '${TZ}')::date = $1::date
         ORDER BY t.tx_date ASC, t.created_at ASC`,
        [bookDate],
      );

      // Informational only: outgoing cheques issued, cleared, or bounced on this date.
      const outgoingChequesRes = await client.query<ChequeActivityRow>(
        `SELECT
           c.id,
           c.cheque_number,
           c.party_name,
           c.bank_name,
           c.payable_date,
           c.cheque_type,
           c.amount::text,
           c.status,
           c.account_id,
           fa.name AS account_name,
           fa.account_type,
           (c.created_at AT TIME ZONE '${TZ}')::date::text AS created_date,
           CASE WHEN c.cleared_at IS NOT NULL THEN (c.cleared_at AT TIME ZONE '${TZ}')::date::text ELSE NULL END AS cleared_date,
           CASE WHEN c.bounced_at IS NOT NULL THEN (c.bounced_at AT TIME ZONE '${TZ}')::date::text ELSE NULL END AS bounced_date
         FROM ${ctx.quotedSchema}.cheques c
         LEFT JOIN ${ctx.quotedSchema}.finance_accounts fa ON fa.id = c.account_id
         WHERE c.direction = 'OUTGOING'
           AND (
             (c.created_at AT TIME ZONE '${TZ}')::date = $1::date
             OR (c.cleared_at IS NOT NULL AND (c.cleared_at AT TIME ZONE '${TZ}')::date = $1::date)
             OR (c.bounced_at IS NOT NULL AND (c.bounced_at AT TIME ZONE '${TZ}')::date = $1::date)
           )
         ORDER BY c.created_at ASC`,
        [bookDate],
      );

      // Payments received on this date (includes both today's sales & settled previous bills).
      const paymentsRes = await client.query<PaymentRow>(
        `SELECT
           pay.id,
           pay.payment_reference,
           pay.receipt_number,
           pay.invoice_id,
           i.invoice_number,
           i.invoice_type,
           (COALESCE(i.issued_at, i.created_at) AT TIME ZONE '${TZ}')::date::text AS invoice_date,
           pt.patient_number,
           COALESCE(pt.full_name, i.customer_name, 'Walk-in Customer') AS patient_name,
           pay.method,
           pay.card_type,
           pay.account_id,
           fa.name AS account_name,
           fa.account_number,
           fa.bank_name,
           pay.external_reference,
           pay.amount::text,
           pay.received_at
         FROM ${ctx.quotedSchema}.payments pay
         JOIN ${ctx.quotedSchema}.invoices i ON i.id = pay.invoice_id
         LEFT JOIN ${ctx.quotedSchema}.patients pt ON pt.id = i.patient_id
         LEFT JOIN ${ctx.quotedSchema}.finance_accounts fa ON fa.id = pay.account_id
         WHERE pay.status = 'RECORDED'
           AND (pay.received_at AT TIME ZONE '${TZ}')::date = $1::date
           AND (
             pay.method <> 'CASH'
             OR pay.account_id = $2
             OR (pay.account_id IS NULL AND $3 = TRUE)
           )
         ORDER BY pay.received_at ASC, pay.id ASC`,
        [bookDate, account.id, account.is_default],
      );

      // Separate today's bills vs previous days' credit bills settled today.
      const cashBills: Array<{
        id: string;
        invoiceId: string;
        invoiceNumber: string;
        invoiceType: string | null;
        receiptNumber: string;
        patientRef: string;
        patientName: string;
        amount: number;
        receivedAt: string;
      }> = [];
      const cardBills: Array<{
        id: string;
        invoiceId: string;
        invoiceNumber: string;
        invoiceType: string | null;
        receiptNumber: string;
        patientRef: string;
        patientName: string;
        cardType: 'VISA' | 'MASTER' | 'AMEX' | 'OTHER' | null;
        bankName: string | null;
        accountName: string | null;
        accountNumber: string | null;
        externalReference: string | null;
        amount: number;
        receivedAt: string;
      }> = [];
      const bankBills: Array<{
        id: string;
        invoiceId: string;
        invoiceNumber: string;
        invoiceType: string | null;
        receiptNumber: string;
        patientRef: string;
        patientName: string;
        cardType: 'VISA' | 'MASTER' | 'AMEX' | 'OTHER' | null;
        bankName: string | null;
        accountName: string | null;
        accountNumber: string | null;
        externalReference: string | null;
        amount: number;
        receivedAt: string;
      }> = [];
      const settledPreviousBills: Array<{
        id: string;
        invoiceId: string;
        invoiceNumber: string;
        invoiceDate: string;
        receiptNumber: string;
        patientRef: string;
        patientName: string;
        method: 'CASH' | 'CARD_EXTERNAL' | 'BANK_TRANSFER';
        bankName: string | null;
        accountName: string | null;
        externalReference: string | null;
        amount: number;
        receivedAt: string;
      }> = [];

      for (const row of paymentsRes.rows) {
        const amount = toNum(row.amount);
        const invoiceNumber = row.invoice_number || row.receipt_number;
        const patientRef = row.patient_number || 'Walk-in';
        const isPreviousBill = row.invoice_date < bookDate;

        if (isPreviousBill) {
          settledPreviousBills.push({
            id: row.id,
            invoiceId: row.invoice_id,
            invoiceNumber,
            invoiceDate: row.invoice_date,
            receiptNumber: row.receipt_number,
            patientRef,
            patientName: row.patient_name,
            method: row.method,
            bankName: row.bank_name,
            accountName: row.account_name,
            externalReference: row.external_reference,
            amount,
            receivedAt: row.received_at.toISOString(),
          });
          continue;
        }

        if (row.method === 'CASH') {
          cashBills.push({
            id: row.id,
            invoiceId: row.invoice_id,
            invoiceNumber,
            invoiceType: row.invoice_type,
            receiptNumber: row.receipt_number,
            patientRef,
            patientName: row.patient_name,
            amount,
            receivedAt: row.received_at.toISOString(),
          });
        } else if (row.method === 'CARD_EXTERNAL') {
          cardBills.push({
            id: row.id,
            invoiceId: row.invoice_id,
            invoiceNumber,
            invoiceType: row.invoice_type,
            receiptNumber: row.receipt_number,
            patientRef,
            patientName: row.patient_name,
            cardType: row.card_type,
            bankName: row.bank_name,
            accountName: row.account_name,
            accountNumber: row.account_number,
            externalReference: row.external_reference,
            amount,
            receivedAt: row.received_at.toISOString(),
          });
        } else if (row.method === 'BANK_TRANSFER') {
          bankBills.push({
            id: row.id,
            invoiceId: row.invoice_id,
            invoiceNumber,
            invoiceType: row.invoice_type,
            receiptNumber: row.receipt_number,
            patientRef,
            patientName: row.patient_name,
            cardType: row.card_type,
            bankName: row.bank_name,
            accountName: row.account_name,
            accountNumber: row.account_number,
            externalReference: row.external_reference,
            amount,
            receivedAt: row.received_at.toISOString(),
          });
        }
      }

      // New credit bills: invoices issued on bookDate with unpaid balance remaining.
      const creditRes = await client.query<CreditInvoiceRow>(
        `SELECT
           i.id,
           i.invoice_number,
           i.invoice_type,
           pt.patient_number,
           COALESCE(pt.full_name, i.customer_name, 'Walk-in Customer') AS patient_name,
           i.invoice_total::text,
           COALESCE(p.paid_total, 0)::numeric(14,2)::text AS paid_amount,
           COALESCE(cn.cn_total, 0)::numeric(14,2)::text AS credit_note_amount,
           (i.invoice_total - COALESCE(p.paid_total, 0) - COALESCE(cn.cn_total, 0))::numeric(14,2)::text AS balance_due,
           COALESCE(i.issued_at, i.created_at) AS issued_at
         FROM ${ctx.quotedSchema}.invoices i
         LEFT JOIN ${ctx.quotedSchema}.patients pt ON pt.id = i.patient_id
         LEFT JOIN (
           SELECT invoice_id, SUM(amount) AS paid_total
           FROM ${ctx.quotedSchema}.payments
           WHERE status = 'RECORDED'
           GROUP BY invoice_id
         ) p ON p.invoice_id = i.id
         LEFT JOIN (
           SELECT invoice_id, SUM(amount) AS cn_total
           FROM ${ctx.quotedSchema}.invoice_credit_notes
           GROUP BY invoice_id
         ) cn ON cn.invoice_id = i.id
         WHERE i.status = 'ISSUED'
           AND (COALESCE(i.issued_at, i.created_at) AT TIME ZONE '${TZ}')::date = $1::date
           AND (i.invoice_total - COALESCE(p.paid_total, 0) - COALESCE(cn.cn_total, 0)) > 0.005
         ORDER BY COALESCE(i.issued_at, i.created_at) ASC`,
        [bookDate],
      );

      const newCreditBills = creditRes.rows.map((row) => ({
        id: row.id,
        invoiceNumber: row.invoice_number || 'DRAFT',
        invoiceType: row.invoice_type,
        patientRef: row.patient_number || 'Walk-in',
        patientName: row.patient_name,
        invoiceTotal: toNum(row.invoice_total),
        paidAmount: toNum(row.paid_amount),
        creditNoteAmount: toNum(row.credit_note_amount),
        balanceDue: toNum(row.balance_due),
        issuedAt: row.issued_at.toISOString(),
      }));

      // Incoming cheques received, cleared, or bounced on this date.
      const chequesRes = await client.query<ChequeActivityRow>(
        `SELECT
           c.id,
           c.cheque_number,
           c.party_name,
           c.bank_name,
           c.payable_date,
           c.cheque_type,
           c.amount::text,
           c.status,
           c.account_id,
           fa.name AS account_name,
           fa.account_type,
           (c.created_at AT TIME ZONE '${TZ}')::date::text AS created_date,
           CASE WHEN c.cleared_at IS NOT NULL THEN (c.cleared_at AT TIME ZONE '${TZ}')::date::text ELSE NULL END AS cleared_date,
           CASE WHEN c.bounced_at IS NOT NULL THEN (c.bounced_at AT TIME ZONE '${TZ}')::date::text ELSE NULL END AS bounced_date
         FROM ${ctx.quotedSchema}.cheques c
         LEFT JOIN ${ctx.quotedSchema}.finance_accounts fa ON fa.id = c.account_id
         WHERE c.direction = 'INCOMING'
           AND (
             (c.created_at AT TIME ZONE '${TZ}')::date = $1::date
             OR (c.cleared_at IS NOT NULL AND (c.cleared_at AT TIME ZONE '${TZ}')::date = $1::date)
             OR (c.bounced_at IS NOT NULL AND (c.bounced_at AT TIME ZONE '${TZ}')::date = $1::date)
           )
         ORDER BY c.created_at ASC`,
        [bookDate],
      );

      let chequeReceived = 0;
      let chequeClearedAsCash = 0;
      let chequeClearedToBank = 0;
      let chequePendingClearance = 0;

      const chequeBills = chequesRes.rows.map((c) => {
        const amount = toNum(c.amount);
        if (c.created_date === bookDate) {
          chequeReceived = round2(chequeReceived + amount);
          if (c.status === 'IN_HAND' || c.status === 'DEPOSITED') {
            chequePendingClearance = round2(chequePendingClearance + amount);
          }
        }
        if (c.cleared_date === bookDate && c.status === 'CLEARED') {
          if (c.account_type === 'CASH') {
            chequeClearedAsCash = round2(chequeClearedAsCash + amount);
          } else {
            chequeClearedToBank = round2(chequeClearedToBank + amount);
          }
        }
        return {
          id: c.id,
          chequeNumber: c.cheque_number,
          partyName: c.party_name,
          bankName: c.bank_name,
          payableDate: toDateOnly(c.payable_date),
          chequeType: c.cheque_type,
          amount,
          status: c.status,
          accountName: c.account_name,
          accountType: c.account_type,
        };
      });

      // Totals
      const cashSalesTotal = round2(cashBills.reduce((s, r) => s + r.amount, 0));
      const cardSalesTotal = round2(cardBills.reduce((s, r) => s + r.amount, 0));
      const bankSalesTotal = round2(bankBills.reduce((s, r) => s + r.amount, 0));
      const creditSalesTotal = round2(newCreditBills.reduce((s, r) => s + r.balanceDue, 0));
      const totalSale = round2(
        cashSalesTotal + cardSalesTotal + bankSalesTotal + chequeReceived + creditSalesTotal,
      );

      // Settled previous bills breakdown by method
      const oldCash = round2(
        settledPreviousBills.filter((r) => r.method === 'CASH').reduce((s, r) => s + r.amount, 0),
      );
      const oldCard = round2(
        settledPreviousBills
          .filter((r) => r.method === 'CARD_EXTERNAL')
          .reduce((s, r) => s + r.amount, 0),
      );
      const oldBank = round2(
        settledPreviousBills
          .filter((r) => r.method === 'BANK_TRANSFER')
          .reduce((s, r) => s + r.amount, 0),
      );
      const oldTotal = round2(oldCash + oldCard + oldBank);

      const outflows = outflowsRes.rows.map((r) => ({
        id: r.id,
        referenceNo: r.reference_no,
        txCategory: r.tx_category,
        partyName: r.party_name,
        description: r.description,
        externalReference: r.external_reference,
        amount: toNum(r.amount),
        txDate: r.tx_date.toISOString(),
      }));

      const bankOutflows = bankOutflowsRes.rows.map((r) => ({
        id: r.id,
        referenceNo: r.reference_no,
        txCategory: r.tx_category,
        partyName: r.party_name,
        description: r.description,
        externalReference: r.external_reference,
        accountId: r.account_id,
        accountName: r.account_name,
        bankName: r.bank_name,
        accountNumber: r.account_number,
        amount: toNum(r.amount),
        txDate: r.tx_date.toISOString(),
      }));
      const bankOutflowsTotal = round2(bankOutflows.reduce((s, r) => s + r.amount, 0));

      let outgoingChequeIssued = 0;
      let outgoingChequeCleared = 0;
      let outgoingChequePending = 0;
      let outgoingChequeBounced = 0;
      const outgoingCheques = outgoingChequesRes.rows.map((c) => {
        const amount = toNum(c.amount);
        if (c.created_date === bookDate) {
          outgoingChequeIssued = round2(outgoingChequeIssued + amount);
          if (c.status === 'IN_HAND' || c.status === 'DEPOSITED') {
            outgoingChequePending = round2(outgoingChequePending + amount);
          }
        }
        if (c.cleared_date === bookDate && c.status === 'CLEARED') {
          outgoingChequeCleared = round2(outgoingChequeCleared + amount);
        }
        if (c.bounced_date === bookDate && c.status === 'BOUNCED') {
          outgoingChequeBounced = round2(outgoingChequeBounced + amount);
        }
        return {
          id: c.id,
          chequeNumber: c.cheque_number,
          partyName: c.party_name,
          bankName: c.bank_name,
          payableDate: toDateOnly(c.payable_date),
          chequeType: c.cheque_type,
          amount,
          status: c.status,
          accountName: c.account_name,
          accountType: c.account_type,
          createdDate: c.created_date,
          clearedDate: c.cleared_date,
          bouncedDate: c.bounced_date,
        };
      });

      const netReceived = round2(
        cashSalesTotal +
        cardSalesTotal +
        bankSalesTotal +
        oldTotal +
        chequeClearedAsCash +
        chequeClearedToBank -
        dayDebits,
      );

      const reconciliationNetCash = round2(openingFloat + cashSalesTotal + oldCash - dayDebits);
      const reconciliationNetCard = round2(cardSalesTotal + oldCard);
      const reconciliationNetBank = round2(bankSalesTotal + oldBank);
      const reconciliationNetCheque = chequeReceived;
      const reconciliationNetCredit = creditSalesTotal;
      const reconciliationNetTotal = round2(
        reconciliationNetCash +
        reconciliationNetCard +
        reconciliationNetBank +
        reconciliationNetCheque +
        reconciliationNetCredit,
      );

      const physicalClosingBalance =
        status === 'CLOSED' && closingRow ? toNum(closingRow.physical_closing_balance) : null;
      const variance =
        physicalClosingBalance !== null ? round2(physicalClosingBalance - expectedCash) : null;

      return {
        timezone: TZ,
        date: bookDate,
        account: {
          id: account.id,
          name: account.name,
          isDefault: account.is_default,
        },
        status,
        closing: closingRow
          ? {
            id: closingRow.id,
            status: closingRow.status,
            openingFloat: toNum(closingRow.opening_float),
            expectedCash: toNum(closingRow.expected_cash),
            physicalClosingBalance: toNum(closingRow.physical_closing_balance),
            variance: toNum(closingRow.variance),
            denominations: normalizeStoredDenominations(closingRow.denominations),
            notes: closingRow.notes,
            closedBy: closingRow.closed_by,
            closedAt: closingRow.closed_at ? closingRow.closed_at.toISOString() : null,
            reopenedBy: closingRow.reopened_by,
            reopenedAt: closingRow.reopened_at ? closingRow.reopened_at.toISOString() : null,
            reopenReason: closingRow.reopen_reason,
          }
          : null,
        summary: {
          cashInDrawer: physicalClosingBalance ?? expectedCash,
          expectedCashInDrawer: expectedCash,
          openingFloat,
          cashOutflows: dayDebits,
          ledgerCredits: dayCredits,
          netReceived,
        },
        salesSummary: {
          cash: cashSalesTotal,
          card: cardSalesTotal,
          visa: round2(cardBills.filter((r) => r.cardType === 'VISA').reduce((s, r) => s + r.amount, 0)),
          master: round2(cardBills.filter((r) => r.cardType === 'MASTER').reduce((s, r) => s + r.amount, 0)),
          amex: round2(cardBills.filter((r) => r.cardType === 'AMEX').reduce((s, r) => s + r.amount, 0)),
          otherCard: round2(
            cardBills
              .filter((r) => !r.cardType || r.cardType === 'OTHER')
              .reduce((s, r) => s + r.amount, 0),
          ),
          bankTransfer: bankSalesTotal,
          cheque: chequeReceived,
          credit: creditSalesTotal,
          bankCardTotal: round2(cardSalesTotal + bankSalesTotal + chequeReceived),
          totalSale,
        },
        cashBills,
        cardBills,
        bankBills,
        chequeBills,
        chequeSummary: {
          received: chequeReceived,
          clearedAsCash: chequeClearedAsCash,
          clearedToBank: chequeClearedToBank,
          pendingClearance: chequePendingClearance,
        },
        settledPreviousBills,
        settledPreviousTotal: oldTotal,
        newCreditBills,
        newCreditTotal: creditSalesTotal,
        cashOutflows: outflows,
        cashOutflowsTotal: dayDebits,
        bankOutflows,
        bankOutflowsTotal,
        outgoingCheques,
        outgoingChequeSummary: {
          issued: outgoingChequeIssued,
          cleared: outgoingChequeCleared,
          pendingClearance: outgoingChequePending,
          bounced: outgoingChequeBounced,
        },
        reconciliation: {
          rows: {
            openingBalance: {
              cash: openingFloat,
              card: 0,
              bankTransfer: 0,
              cheque: 0,
              credit: 0,
              total: openingFloat,
            },
            salesRevenue: {
              cash: cashSalesTotal,
              card: cardSalesTotal,
              bankTransfer: bankSalesTotal,
              cheque: chequeReceived,
              credit: creditSalesTotal,
              total: totalSale,
            },
            oldCreditCollected: {
              cash: oldCash,
              card: oldCard,
              bankTransfer: oldBank,
              cheque: 0,
              credit: 0,
              total: oldTotal,
            },
            cashOutflows: {
              cash: dayDebits,
              card: 0,
              bankTransfer: 0,
              cheque: 0,
              credit: 0,
              total: dayDebits,
            },
            netTotal: {
              cash: reconciliationNetCash,
              card: reconciliationNetCard,
              bankTransfer: reconciliationNetBank,
              cheque: reconciliationNetCheque,
              credit: reconciliationNetCredit,
              total: reconciliationNetTotal,
            },
          },
          expectedCashInTill: expectedCash,
          physicalClosingBalance,
          variance,
        },
      };
    });
  }

  async saveDraft(ctx: ClinicContext, dto: CloseCashBookDto) {
    const bookDate = dto.date.slice(0, 10);
    const { counts, total: physicalClosingBalance } = normalizeDenominations(dto.denominations);

    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const account = await this.resolveCashAccount(client, ctx.quotedSchema, dto.accountId);

        const existingRes = await client.query<{ status: 'OPEN' | 'CLOSED' }>(
          `SELECT status FROM ${ctx.quotedSchema}.finance_cash_book_closings
           WHERE account_id = $1 AND book_date = $2::date
           FOR UPDATE`,
          [account.id, bookDate],
        );
        if (existingRes.rows[0]?.status === 'CLOSED') {
          throw new BadRequestException(
            'This day\'s cash book is already closed. A clinic manager must reopen it first.',
          );
        }

        const { openingFloat, expectedCash } = await this.computeDayDrawerBalances(
          client,
          ctx.quotedSchema,
          account,
          bookDate,
        );
        const variance = round2(physicalClosingBalance - expectedCash);
        const notes = dto.notes?.trim() || null;

        const id = randomUUID();
        const res = await client.query<ClosingRow>(
          `INSERT INTO ${ctx.quotedSchema}.finance_cash_book_closings (
            id, account_id, book_date, status, opening_float, expected_cash,
            physical_closing_balance, variance, denominations, notes, updated_at
          ) VALUES (
            $1, $2, $3::date, 'OPEN', $4::numeric(14,2), $5::numeric(14,2),
            $6::numeric(14,2), $7::numeric(14,2), $8::jsonb, $9, NOW()
          )
          ON CONFLICT (account_id, book_date) DO UPDATE SET
            opening_float = EXCLUDED.opening_float,
            expected_cash = EXCLUDED.expected_cash,
            physical_closing_balance = EXCLUDED.physical_closing_balance,
            variance = EXCLUDED.variance,
            denominations = EXCLUDED.denominations,
            notes = COALESCE(EXCLUDED.notes, ${ctx.quotedSchema}.finance_cash_book_closings.notes),
            updated_at = NOW()
          RETURNING id, account_id, book_date, status,
                    opening_float::text, expected_cash::text,
                    physical_closing_balance::text, variance::text,
                    denominations, notes, closed_by, closed_at,
                    reopened_by, reopened_at, reopen_reason`,
          [
            id,
            account.id,
            bookDate,
            openingFloat.toFixed(2),
            expectedCash.toFixed(2),
            physicalClosingBalance.toFixed(2),
            variance.toFixed(2),
            JSON.stringify(counts),
            notes,
          ],
        );

        await client.query('COMMIT');
        const row = res.rows[0];
        return {
          id: row.id,
          accountId: row.account_id,
          bookDate: toDateOnly(row.book_date),
          status: row.status,
          openingFloat: toNum(row.opening_float),
          expectedCash: toNum(row.expected_cash),
          physicalClosingBalance: toNum(row.physical_closing_balance),
          variance: toNum(row.variance),
          denominations: normalizeStoredDenominations(row.denominations),
          notes: row.notes,
        };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  async closeCashBook(ctx: ClinicContext, dto: CloseCashBookDto) {
    const bookDate = dto.date.slice(0, 10);
    const { counts, total: physicalClosingBalance } = normalizeDenominations(dto.denominations);

    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const account = await this.resolveCashAccount(client, ctx.quotedSchema, dto.accountId);

        const existingRes = await client.query<{ status: 'OPEN' | 'CLOSED' }>(
          `SELECT status FROM ${ctx.quotedSchema}.finance_cash_book_closings
           WHERE account_id = $1 AND book_date = $2::date
           FOR UPDATE`,
          [account.id, bookDate],
        );
        if (existingRes.rows[0]?.status === 'CLOSED') {
          throw new BadRequestException(
            'This day\'s cash book is already closed. A clinic manager must reopen it first.',
          );
        }

        const { openingFloat, expectedCash } = await this.computeDayDrawerBalances(
          client,
          ctx.quotedSchema,
          account,
          bookDate,
        );
        const variance = round2(physicalClosingBalance - expectedCash);
        const notes = dto.notes?.trim() || null;

        const id = randomUUID();
        const res = await client.query<ClosingRow>(
          `INSERT INTO ${ctx.quotedSchema}.finance_cash_book_closings (
            id, account_id, book_date, status, opening_float, expected_cash,
            physical_closing_balance, variance, denominations, notes,
            closed_by, closed_at, updated_at
          ) VALUES (
            $1, $2, $3::date, 'CLOSED', $4::numeric(14,2), $5::numeric(14,2),
            $6::numeric(14,2), $7::numeric(14,2), $8::jsonb, $9,
            $10, NOW(), NOW()
          )
          ON CONFLICT (account_id, book_date) DO UPDATE SET
            status = 'CLOSED',
            opening_float = EXCLUDED.opening_float,
            expected_cash = EXCLUDED.expected_cash,
            physical_closing_balance = EXCLUDED.physical_closing_balance,
            variance = EXCLUDED.variance,
            denominations = EXCLUDED.denominations,
            notes = EXCLUDED.notes,
            closed_by = EXCLUDED.closed_by,
            closed_at = NOW(),
            updated_at = NOW()
          RETURNING id, account_id, book_date, status,
                    opening_float::text, expected_cash::text,
                    physical_closing_balance::text, variance::text,
                    denominations, notes, closed_by, closed_at,
                    reopened_by, reopened_at, reopen_reason`,
          [
            id,
            account.id,
            bookDate,
            openingFloat.toFixed(2),
            expectedCash.toFixed(2),
            physicalClosingBalance.toFixed(2),
            variance.toFixed(2),
            JSON.stringify(counts),
            notes,
            ctx.userId,
          ],
        );

        // Keep Cash Drawer -> Count History automatically in sync.
        const countNote = notes
          ? `Daily Cash Book close (${bookDate}) — ${notes}`
          : `Daily Cash Book close (${bookDate})`;
        await client.query(
          `INSERT INTO ${ctx.quotedSchema}.finance_cash_counts (
            id, account_id, counted_amount, book_balance, variance, notes, counted_by
          ) VALUES ($1, $2, $3::numeric(14,2), $4::numeric(14,2), $5::numeric(14,2), $6, $7)`,
          [
            randomUUID(),
            account.id,
            physicalClosingBalance.toFixed(2),
            expectedCash.toFixed(2),
            variance.toFixed(2),
            countNote,
            ctx.userId,
          ],
        );

        await client.query('COMMIT');
        const row = res.rows[0];
        return {
          id: row.id,
          accountId: row.account_id,
          bookDate: toDateOnly(row.book_date),
          status: row.status,
          openingFloat: toNum(row.opening_float),
          expectedCash: toNum(row.expected_cash),
          physicalClosingBalance: toNum(row.physical_closing_balance),
          variance: toNum(row.variance),
          denominations: normalizeStoredDenominations(row.denominations),
          notes: row.notes,
          closedBy: row.closed_by,
          closedAt: row.closed_at ? row.closed_at.toISOString() : null,
        };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  async reopenCashBook(ctx: ClinicContext, dto: ReopenCashBookDto) {
    const bookDate = dto.date.slice(0, 10);

    return this.sql.withClient(async (client) => {
      const account = await this.resolveCashAccount(client, ctx.quotedSchema, dto.accountId);
      const res = await client.query<ClosingRow>(
        `UPDATE ${ctx.quotedSchema}.finance_cash_book_closings
         SET status = 'OPEN',
             reopened_by = $3,
             reopened_at = NOW(),
             reopen_reason = $4,
             updated_at = NOW()
         WHERE account_id = $1 AND book_date = $2::date
         RETURNING id, account_id, book_date, status,
                   opening_float::text, expected_cash::text,
                   physical_closing_balance::text, variance::text,
                   denominations, notes, closed_by, closed_at,
                   reopened_by, reopened_at, reopen_reason`,
        [account.id, bookDate, ctx.userId, dto.reason?.trim() || null],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('No closed cash book found for the selected date');
      }
      const row = res.rows[0];
      return {
        id: row.id,
        accountId: row.account_id,
        bookDate: toDateOnly(row.book_date),
        status: row.status,
        reopenedBy: row.reopened_by,
        reopenedAt: row.reopened_at ? row.reopened_at.toISOString() : null,
        reopenReason: row.reopen_reason,
      };
    });
  }
}
