import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { ClinicContext } from '../clinic-context/clinic-context.service.js';
import { TenantSqlClient } from '../tenant-provisioning/tenant-sql.client.js';
import type {
  CreateAdjustmentDto,
  CreateReconciliationDto,
  CreateTransferDto,
  FinanceDirection,
  FinancePartyType,
  FinanceTxCategory,
  LedgerQueryDto,
} from './dto/finance.dto.js';

export type PostFinanceTransactionInput = {
  accountId: string;
  txDate?: Date | string;
  txCategory: FinanceTxCategory;
  direction: FinanceDirection;
  amount: number;
  partyType?: FinancePartyType | null;
  partyId?: string | null;
  partyName?: string | null;
  description: string;
  externalReference?: string | null;
  sourceTable?: string | null;
  sourceId?: string | null;
  transferGroupId?: string | null;
  createdBy: string;
};

type LedgerRow = {
  id: string;
  reference_no: string;
  account_id: string;
  account_name: string;
  account_type: 'CASH' | 'BANK';
  tx_date: Date;
  tx_category: FinanceTxCategory;
  direction: FinanceDirection;
  amount: string;
  party_type: FinancePartyType | null;
  party_id: string | null;
  party_name: string | null;
  description: string;
  external_reference: string | null;
  source_table: string | null;
  source_id: string | null;
  transfer_group_id: string | null;
  created_by: string;
  created_at: Date;
};

type CashCountRow = {
  id: string;
  account_id: string;
  counted_amount: string;
  book_balance: string;
  variance: string;
  notes: string | null;
  counted_at: Date;
  counted_by: string;
};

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

function startOfMonthColombo(): string {
  return `${todayColombo().slice(0, 7)}-01`;
}

function parseDateRange(fromInput?: string, toInput?: string): { from: string; to: string } {
  const from = (fromInput ?? startOfMonthColombo()).slice(0, 10);
  const to = (toInput ?? todayColombo()).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    throw new BadRequestException('Dates must be in YYYY-MM-DD format');
  }
  if (from > to) {
    throw new BadRequestException('From date must be on or before To date');
  }
  return { from, to };
}

function sequenceMeta(category: FinanceTxCategory): { column: string; prefix: string } {
  switch (category) {
    case 'RECEIPT':
      return { column: 'tx_rec_seq', prefix: 'TX-REC' };
    case 'TRANSFER_IN':
    case 'TRANSFER_OUT':
      return { column: 'tx_trf_seq', prefix: 'TX-TRF' };
    case 'ADJUSTMENT':
      return { column: 'tx_adj_seq', prefix: 'TX-ADJ' };
    case 'REVERSAL':
      return { column: 'tx_rev_seq', prefix: 'TX-REV' };
    case 'REFUND':
    case 'SUPPLIER_PAYMENT':
    case 'DOCTOR_PAYOUT':
    case 'LAB_EXPENSE':
    case 'CHEQUE_CLEAR':
    default:
      return { column: 'tx_pay_seq', prefix: 'TX-PAY' };
  }
}

@Injectable()
export class FinanceLedgerService {
  constructor(private readonly sql: TenantSqlClient) {}

  /**
   * Generates a unique human-readable ledger reference inside the caller's transaction.
   */
  private async nextReferenceNo(
    client: PoolClient,
    quotedSchema: string,
    category: FinanceTxCategory,
    txDate: Date,
  ): Promise<string> {
    const { column, prefix } = sequenceMeta(category);
    const yearShort = new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ,
      year: '2-digit',
    }).format(txDate);

    // Ensure singleton sequence row exists and advance atomically.
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const seqRes = await client.query<{ next_val: string }>(
        `INSERT INTO ${quotedSchema}.finance_sequences (id, ${column})
         VALUES (TRUE, 1)
         ON CONFLICT (id) DO UPDATE
           SET ${column} = ${quotedSchema}.finance_sequences.${column} + 1
         RETURNING ${column}::text AS next_val`,
      );
      const nextVal = seqRes.rows[0]?.next_val ?? '1';
      const candidate = `${prefix}-${yearShort}-${nextVal.padStart(4, '0')}`;
      const dup = await client.query(
        `SELECT 1 FROM ${quotedSchema}.finance_transactions WHERE reference_no = $1 LIMIT 1`,
        [candidate],
      );
      if (dup.rowCount === 0) return candidate;
    }

    throw new BadRequestException('Unable to allocate a unique transaction reference number');
  }

  /**
   * Reusable transactional helper to post a Cash or Bank movement into `finance_transactions`.
   * Idempotent on `(source_table, source_id, tx_category)` when `sourceId` is set.
   */
  async postTransaction(
    client: PoolClient,
    quotedSchema: string,
    input: PostFinanceTransactionInput,
  ): Promise<{ id: string; referenceNo: string; skipped: boolean }> {
    const amount = toNum(input.amount);
    if (amount <= 0) {
      throw new BadRequestException('Transaction amount must be greater than 0');
    }

    if (input.sourceTable && input.sourceId) {
      const existing = await client.query<{ id: string; reference_no: string }>(
        `SELECT id, reference_no
         FROM ${quotedSchema}.finance_transactions
         WHERE source_table = $1 AND source_id = $2 AND tx_category = $3
         LIMIT 1`,
        [input.sourceTable, input.sourceId, input.txCategory],
      );
      if (existing.rows[0]) {
        return {
          id: existing.rows[0].id,
          referenceNo: existing.rows[0].reference_no,
          skipped: true,
        };
      }
    }

    const txDate = input.txDate ? new Date(input.txDate) : new Date();
    if (Number.isNaN(txDate.getTime())) {
      throw new BadRequestException('Invalid transaction date');
    }

    // Real-world balance guard: lock the account row and block outflows that exceed
    // available funds (CASH cannot go negative; BANK cannot exceed balance + OD limit).
    // Adjustments and reversals are exempt so physical counts / corrections can still be posted.
    if (
      input.direction === 'DEBIT' &&
      input.txCategory !== 'ADJUSTMENT' &&
      input.txCategory !== 'REVERSAL'
    ) {
      const acctRes = await client.query<{
        id: string;
        name: string;
        account_type: 'CASH' | 'BANK';
        od_limit: string;
      }>(
        `SELECT id, name, account_type, od_limit::text
         FROM ${quotedSchema}.finance_accounts
         WHERE id = $1
         FOR UPDATE`,
        [input.accountId],
      );
      const acct = acctRes.rows[0];
      if (!acct) {
        throw new NotFoundException('Selected finance account not found');
      }

      const currentBalance = await this.getAccountBalance(client, quotedSchema, input.accountId);
      const odLimit = acct.account_type === 'BANK' ? Math.max(0, toNum(acct.od_limit)) : 0;
      const available = round2(currentBalance + odLimit);

      if (amount > available + 0.005) {
        const label = acct.account_type === 'BANK' && odLimit > 0 ? 'Available (incl. OD)' : 'Available';
        throw new BadRequestException(
          `Insufficient balance in ${acct.name}. ${label}: LKR ${available.toLocaleString('en-LK', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}, Required: LKR ${amount.toLocaleString('en-LK', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}.`,
        );
      }
    }

    const id = randomUUID();
    const referenceNo = await this.nextReferenceNo(client, quotedSchema, input.txCategory, txDate);

    const inserted = await client.query<{ id: string; reference_no: string }>(
      `INSERT INTO ${quotedSchema}.finance_transactions (
        id, reference_no, account_id, tx_date, tx_category, direction, amount,
        party_type, party_id, party_name, description, external_reference,
        source_table, source_id, transfer_group_id, created_by
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7::numeric(14,2),
        $8, $9, $10, $11, $12,
        $13, $14, $15, $16
      )
      RETURNING id, reference_no`,
      [
        id,
        referenceNo,
        input.accountId,
        txDate.toISOString(),
        input.txCategory,
        input.direction,
        amount.toFixed(2),
        input.partyType ?? null,
        input.partyId ?? null,
        input.partyName?.trim() || null,
        input.description.trim(),
        input.externalReference?.trim() || null,
        input.sourceTable ?? null,
        input.sourceId ?? null,
        input.transferGroupId ?? null,
        input.createdBy,
      ],
    );

    return {
      id: inserted.rows[0].id,
      referenceNo: inserted.rows[0].reference_no,
      skipped: false,
    };
  }

  async resolveDefaultAccountId(
    client: PoolClient,
    quotedSchema: string,
    accountType: 'CASH' | 'BANK',
  ): Promise<string | null> {
    const res = await client.query<{ id: string }>(
      `SELECT id FROM ${quotedSchema}.finance_accounts
       WHERE account_type = $1 AND active = TRUE
       ORDER BY is_default DESC, created_at ASC
       LIMIT 1`,
      [accountType],
    );
    return res.rows[0]?.id ?? null;
  }

  /**
   * Resolves the target `finance_accounts.id` for a given payment method.
   * Uses the explicit accountId if provided and valid; otherwise picks the default
   * CASH or BANK account (falling back to the other type only if none exists).
   */
  async resolveAccountIdForMethod(
    client: PoolClient,
    quotedSchema: string,
    method: string,
    explicitAccountId?: string | null,
  ): Promise<string | null> {
    if (explicitAccountId) {
      const check = await client.query<{ id: string }>(
        `SELECT id FROM ${quotedSchema}.finance_accounts WHERE id = $1 AND active = TRUE`,
        [explicitAccountId],
      );
      if (!check.rows[0]) {
        throw new NotFoundException('Selected finance account not found or inactive');
      }
      return check.rows[0].id;
    }

    const upper = method.trim().toUpperCase();
    const preferredType: 'CASH' | 'BANK' = upper === 'CASH' ? 'CASH' : 'BANK';

    // Never cross-fallback between CASH and BANK: dumping CARD/BANK_TRANSFER
    // receipts into the physical Cash Drawer corrupts cash reconciliation.
    // Fail explicitly rather than silently skipping the ledger entry.
    const defaultId = await this.resolveDefaultAccountId(client, quotedSchema, preferredType);
    if (!defaultId) {
      throw new BadRequestException(
        preferredType === 'BANK'
          ? 'No active bank account is configured. Please add a bank account in Finance → Banks or Billing Settings before recording a bank/card payment.'
          : 'No active cash drawer account is configured. Please add a cash account in Finance → Cash Drawer or Billing Settings before recording a cash payment.',
      );
    }
    return defaultId;
  }

  async getAccountBalance(
    client: PoolClient,
    quotedSchema: string,
    accountId: string,
  ): Promise<number> {
    const res = await client.query<{ balance: string }>(
      `SELECT (
         a.opening_balance
         + COALESCE((
           SELECT SUM(CASE WHEN t.direction = 'CREDIT' THEN t.amount ELSE -t.amount END)
           FROM ${quotedSchema}.finance_transactions t
           WHERE t.account_id = a.id
         ), 0)
       )::numeric(14,2)::text AS balance
       FROM ${quotedSchema}.finance_accounts a
       WHERE a.id = $1`,
      [accountId],
    );
    if (!res.rows[0]) {
      throw new NotFoundException('Finance account not found');
    }
    return toNum(res.rows[0].balance);
  }

  async getLedger(ctx: ClinicContext, query: LedgerQueryDto) {
    const { from, to } = parseDateRange(query.from, query.to);

    return this.sql.withClient(async (client) => {
      // Base scope (account / accountType) for accurate Opening & Closing balances
      const accountConditions: string[] = [];
      const accountParams: unknown[] = [];

      if (query.accountId) {
        accountParams.push(query.accountId);
        accountConditions.push(`a.id = $${accountParams.length}`);
      }
      if (query.accountType) {
        accountParams.push(query.accountType);
        accountConditions.push(`a.account_type = $${accountParams.length}`);
      }

      const accountWhere = accountConditions.length > 0 ? `WHERE ${accountConditions.join(' AND ')}` : '';

      const openingBaseRes = await client.query<{ opening_base: string }>(
        `SELECT COALESCE(SUM(a.opening_balance), 0)::numeric(14,2)::text AS opening_base
         FROM ${ctx.quotedSchema}.finance_accounts a
         ${accountWhere}`,
        accountParams,
      );
      const openingBase = toNum(openingBaseRes.rows[0]?.opening_base);

      const priorParams = [...accountParams, from];
      const priorDateIdx = priorParams.length;
      const priorJoinWhere =
        accountConditions.length > 0
          ? `${accountWhere} AND (t.tx_date AT TIME ZONE '${TZ}')::date < $${priorDateIdx}::date`
          : `WHERE (t.tx_date AT TIME ZONE '${TZ}')::date < $${priorDateIdx}::date`;

      const priorDeltaRes = await client.query<{ delta: string }>(
        `SELECT COALESCE(SUM(CASE WHEN t.direction = 'CREDIT' THEN t.amount ELSE -t.amount END), 0)::numeric(14,2)::text AS delta
         FROM ${ctx.quotedSchema}.finance_transactions t
         JOIN ${ctx.quotedSchema}.finance_accounts a ON a.id = t.account_id
         ${priorJoinWhere}`,
        priorParams,
      );
      const openingBalance = round2(openingBase + toNum(priorDeltaRes.rows[0]?.delta));

      // All transactions in [from, to] for scope (used for running balance, totals, and cashFlowSeries)
      const rangeParams = [...accountParams, from, to];
      const fromIdx = accountParams.length + 1;
      const toIdx = accountParams.length + 2;
      const rangeWhere =
        accountConditions.length > 0
          ? `${accountWhere} AND (t.tx_date AT TIME ZONE '${TZ}')::date BETWEEN $${fromIdx}::date AND $${toIdx}::date`
          : `WHERE (t.tx_date AT TIME ZONE '${TZ}')::date BETWEEN $${fromIdx}::date AND $${toIdx}::date`;

      const txRes = await client.query<LedgerRow>(
        `SELECT t.id, t.reference_no, t.account_id, a.name AS account_name, a.account_type,
                t.tx_date, t.tx_category, t.direction, t.amount::text AS amount,
                t.party_type, t.party_id, t.party_name, t.description, t.external_reference,
                t.source_table, t.source_id, t.transfer_group_id, t.created_by, t.created_at
         FROM ${ctx.quotedSchema}.finance_transactions t
         JOIN ${ctx.quotedSchema}.finance_accounts a ON a.id = t.account_id
         ${rangeWhere}
         ORDER BY t.tx_date ASC, t.created_at ASC, t.id ASC`,
        rangeParams,
      );

      let runningBalance = openingBalance;
      let totalCredit = 0;
      let totalDebit = 0;
      const dailyMap = new Map<string, { credit: number; debit: number }>();

      const allItems = txRes.rows.map((row) => {
        const amt = toNum(row.amount);
        if (row.direction === 'CREDIT') {
          totalCredit = round2(totalCredit + amt);
          runningBalance = round2(runningBalance + amt);
        } else {
          totalDebit = round2(totalDebit + amt);
          runningBalance = round2(runningBalance - amt);
        }

        const dateKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(row.tx_date);
        const day = dailyMap.get(dateKey) ?? { credit: 0, debit: 0 };
        if (row.direction === 'CREDIT') day.credit = round2(day.credit + amt);
        else day.debit = round2(day.debit + amt);
        dailyMap.set(dateKey, day);

        return {
          id: row.id,
          referenceNo: row.reference_no,
          accountId: row.account_id,
          accountName: row.account_name,
          accountType: row.account_type,
          txDate: row.tx_date.toISOString(),
          txCategory: row.tx_category,
          direction: row.direction,
          amount: amt,
          partyType: row.party_type,
          partyId: row.party_id,
          partyName: row.party_name,
          description: row.description,
          externalReference: row.external_reference,
          sourceTable: row.source_table,
          sourceId: row.source_id,
          transferGroupId: row.transfer_group_id,
          createdBy: row.created_by,
          createdAt: row.created_at.toISOString(),
          balanceAfter: runningBalance,
        };
      });

      const searchNeedle = query.search?.trim().toLowerCase() ?? '';
      const filteredItems = allItems.filter((item) => {
        if (query.category && item.txCategory !== query.category) return false;
        if (query.direction && item.direction !== query.direction) return false;
        if (searchNeedle) {
          const hay = [
            item.referenceNo,
            item.description,
            item.partyName ?? '',
            item.externalReference ?? '',
            item.accountName,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(searchNeedle)) return false;
        }
        return true;
      });

      const cashFlowSeries = Array.from(dailyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, totals]) => ({ date, credit: totals.credit, debit: totals.debit }));

      const netMovement = round2(totalCredit - totalDebit);
      const closingBalance = round2(openingBalance + netMovement);

      return {
        timezone: TZ,
        from,
        to,
        openingBalance,
        totalCredit,
        totalDebit,
        netMovement,
        closingBalance,
        cashFlowSeries,
        items: filteredItems,
      };
    });
  }

  async createTransfer(ctx: ClinicContext, dto: CreateTransferDto) {
    if (dto.fromAccountId === dto.toAccountId) {
      throw new BadRequestException('Source and destination accounts must be different');
    }

    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        // Lock both accounts in deterministic UUID order to avoid A->B vs B->A deadlocks.
        const sortedIds = [dto.fromAccountId, dto.toAccountId].sort();
        const accountsRes = await client.query<{ id: string; name: string; active: boolean }>(
          `SELECT id, name, active FROM ${ctx.quotedSchema}.finance_accounts
           WHERE id = ANY($1::uuid[])
           ORDER BY id ASC
           FOR UPDATE`,
          [sortedIds],
        );
        const fromAcc = accountsRes.rows.find((r) => r.id === dto.fromAccountId);
        const toAcc = accountsRes.rows.find((r) => r.id === dto.toAccountId);
        if (!fromAcc || !fromAcc.active) {
          throw new NotFoundException('Source account not found or inactive');
        }
        if (!toAcc || !toAcc.active) {
          throw new NotFoundException('Destination account not found or inactive');
        }

        const transferGroupId = randomUUID();
        const txDate = dto.txDate ? new Date(dto.txDate) : new Date();
        const noteSuffix = dto.notes?.trim() ? ` — ${dto.notes.trim()}` : '';

        const outTx = await this.postTransaction(client, ctx.quotedSchema, {
          accountId: fromAcc.id,
          txDate,
          txCategory: 'TRANSFER_OUT',
          direction: 'DEBIT',
          amount: dto.amount,
          partyType: 'OTHER',
          partyName: toAcc.name,
          description: `Transfer to ${toAcc.name}${noteSuffix}`,
          externalReference: dto.referenceNo ?? null,
          transferGroupId,
          createdBy: ctx.userId,
        });

        const inTx = await this.postTransaction(client, ctx.quotedSchema, {
          accountId: toAcc.id,
          txDate,
          txCategory: 'TRANSFER_IN',
          direction: 'CREDIT',
          amount: dto.amount,
          partyType: 'OTHER',
          partyName: fromAcc.name,
          description: `Transfer from ${fromAcc.name}${noteSuffix}`,
          externalReference: dto.referenceNo ?? null,
          transferGroupId,
          createdBy: ctx.userId,
        });

        await client.query('COMMIT');
        return {
          transferGroupId,
          amount: toNum(dto.amount),
          txDate: txDate.toISOString(),
          fromAccount: { id: fromAcc.id, name: fromAcc.name },
          toAccount: { id: toAcc.id, name: toAcc.name },
          debitTransaction: outTx,
          creditTransaction: inTx,
        };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  async createAdjustment(ctx: ClinicContext, dto: CreateAdjustmentDto) {
    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const accRes = await client.query<{ id: string; name: string; active: boolean }>(
          `SELECT id, name, active FROM ${ctx.quotedSchema}.finance_accounts WHERE id = $1`,
          [dto.accountId],
        );
        const acc = accRes.rows[0];
        if (!acc || !acc.active) {
          throw new NotFoundException('Account not found or inactive');
        }

        const txDate = dto.txDate ? new Date(dto.txDate) : new Date();
        const tx = await this.postTransaction(client, ctx.quotedSchema, {
          accountId: acc.id,
          txDate,
          txCategory: 'ADJUSTMENT',
          direction: dto.direction,
          amount: dto.amount,
          partyType: 'OTHER',
          description: dto.description,
          externalReference: dto.referenceNo ?? null,
          createdBy: ctx.userId,
        });

        await client.query('COMMIT');
        return {
          id: tx.id,
          referenceNo: tx.referenceNo,
          accountId: acc.id,
          accountName: acc.name,
          direction: dto.direction,
          amount: toNum(dto.amount),
          txDate: txDate.toISOString(),
          description: dto.description.trim(),
        };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  async createReconciliation(ctx: ClinicContext, dto: CreateReconciliationDto) {
    return this.sql.withClient(async (client) => {
      const bookBalance = await this.getAccountBalance(client, ctx.quotedSchema, dto.accountId);
      const countedAmount = toNum(dto.countedAmount);
      const variance = round2(countedAmount - bookBalance);
      const id = randomUUID();

      const res = await client.query<CashCountRow>(
        `INSERT INTO ${ctx.quotedSchema}.finance_cash_counts (
          id, account_id, counted_amount, book_balance, variance, notes, counted_by
        ) VALUES ($1, $2, $3::numeric(14,2), $4::numeric(14,2), $5::numeric(14,2), $6, $7)
        RETURNING id, account_id, counted_amount::text, book_balance::text, variance::text,
                  notes, counted_at, counted_by`,
        [
          id,
          dto.accountId,
          countedAmount.toFixed(2),
          bookBalance.toFixed(2),
          variance.toFixed(2),
          dto.notes?.trim() || null,
          ctx.userId,
        ],
      );
      const row = res.rows[0];
      return {
        id: row.id,
        accountId: row.account_id,
        countedAmount: toNum(row.counted_amount),
        bookBalance: toNum(row.book_balance),
        variance: toNum(row.variance),
        reconciliationRequired: variance !== 0,
        notes: row.notes,
        countedAt: row.counted_at.toISOString(),
        countedBy: row.counted_by,
      };
    });
  }

  async getLatestReconciliation(ctx: ClinicContext, accountId: string) {
    return this.sql.withClient(async (client) => {
      const currentBookBalance = await this.getAccountBalance(client, ctx.quotedSchema, accountId);
      const res = await client.query<CashCountRow>(
        `SELECT id, account_id, counted_amount::text, book_balance::text, variance::text,
                notes, counted_at, counted_by
         FROM ${ctx.quotedSchema}.finance_cash_counts
         WHERE account_id = $1
         ORDER BY counted_at DESC
         LIMIT 1`,
        [accountId],
      );
      const row = res.rows[0];
      if (!row) {
        return {
          latest: null,
          currentBookBalance,
          reconciliationRequired: false,
        };
      }
      const variance = toNum(row.variance);
      return {
        latest: {
          id: row.id,
          accountId: row.account_id,
          countedAmount: toNum(row.counted_amount),
          bookBalance: toNum(row.book_balance),
          variance,
          notes: row.notes,
          countedAt: row.counted_at.toISOString(),
          countedBy: row.counted_by,
        },
        currentBookBalance,
        reconciliationRequired: variance !== 0,
      };
    });
  }

  async listReconciliations(ctx: ClinicContext, accountId: string) {
    return this.sql.withClient(async (client) => {
      const res = await client.query<CashCountRow>(
        `SELECT id, account_id, counted_amount::text, book_balance::text, variance::text,
                notes, counted_at, counted_by
         FROM ${ctx.quotedSchema}.finance_cash_counts
         WHERE account_id = $1
         ORDER BY counted_at DESC
         LIMIT 100`,
        [accountId],
      );
      return {
        items: res.rows.map((row) => ({
          id: row.id,
          accountId: row.account_id,
          countedAmount: toNum(row.counted_amount),
          bookBalance: toNum(row.book_balance),
          variance: toNum(row.variance),
          notes: row.notes,
          countedAt: row.counted_at.toISOString(),
          countedBy: row.counted_by,
        })),
      };
    });
  }
}
