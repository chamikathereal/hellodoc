import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { ClinicContext } from '../clinic-context/clinic-context.service.js';
import { TenantSqlClient } from '../tenant-provisioning/tenant-sql.client.js';
import type {
  BounceChequeDto,
  ChequeDirection,
  ChequeStatus,
  ChequeType,
  ClearChequeDto,
  CreateAccountDto,
  CreateChequeDto,
  DepositChequeDto,
  FinanceAccountType,
  FinancePartyType,
  ListAccountsQueryDto,
  ListChequesQueryDto,
  UpdateAccountDto,
} from './dto/finance.dto.js';
import { FinanceLedgerService } from './finance-ledger.service.js';

type AccountRow = {
  id: string;
  name: string;
  account_type: FinanceAccountType;
  bank_name: string | null;
  branch_name: string | null;
  account_number: string | null;
  od_limit: string;
  opening_balance: string;
  opening_balance_date: Date | string;
  is_default: boolean;
  is_main_income: boolean;
  is_main_expense: boolean;
  active: boolean;
  created_at: Date;
  updated_at: Date;
  current_balance: string;
  pending_incoming_cheques: string;
};

type ChequeRow = {
  id: string;
  cheque_number: string;
  direction: ChequeDirection;
  party_type: FinancePartyType;
  party_id: string | null;
  party_name: string;
  bank_name: string;
  payable_date: Date | string;
  cheque_type: ChequeType;
  amount: string;
  status: ChequeStatus;
  account_id: string | null;
  account_name: string | null;
  source_table: string | null;
  source_id: string | null;
  notes: string | null;
  deposited_at: Date | null;
  cleared_at: Date | null;
  bounced_at: Date | null;
  created_by: string;
  created_at: Date;
};

const TZ = 'Asia/Colombo';

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function toNum(value: string | number | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? round2(n) : 0;
}

function toDateOnly(value: Date | string | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 10);
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(value);
}

function cleanOptional(value?: string | null): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function mapAccount(row: AccountRow) {
  const currentBalance = toNum(row.current_balance);
  const odLimit = toNum(row.od_limit);
  const availableBalance =
    row.account_type === 'BANK' ? round2(currentBalance + odLimit) : currentBalance;

  return {
    id: row.id,
    name: row.name,
    accountType: row.account_type,
    bankName: row.bank_name,
    branchName: row.branch_name,
    accountNumber: row.account_number,
    odLimit,
    openingBalance: toNum(row.opening_balance),
    openingBalanceDate: toDateOnly(row.opening_balance_date),
    isDefault: row.is_default,
    isMainIncome: Boolean(row.is_main_income),
    isMainExpense: Boolean(row.is_main_expense),
    active: row.active,
    currentBalance,
    availableBalance,
    pendingIncomingCheques: toNum(row.pending_incoming_cheques),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function mapCheque(row: ChequeRow) {
  return {
    id: row.id,
    chequeNumber: row.cheque_number,
    direction: row.direction,
    partyType: row.party_type,
    partyId: row.party_id,
    partyName: row.party_name,
    bankName: row.bank_name,
    payableDate: toDateOnly(row.payable_date),
    chequeType: row.cheque_type === 'OPEN' ? 'OPEN' : 'CROSSED',
    amount: toNum(row.amount),
    status: row.status,
    accountId: row.account_id,
    accountName: row.account_name,
    sourceTable: row.source_table,
    sourceId: row.source_id,
    notes: row.notes,
    depositedAt: row.deposited_at ? row.deposited_at.toISOString() : null,
    clearedAt: row.cleared_at ? row.cleared_at.toISOString() : null,
    bouncedAt: row.bounced_at ? row.bounced_at.toISOString() : null,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString(),
  };
}

@Injectable()
export class FinanceService {
  constructor(
    private readonly sql: TenantSqlClient,
    private readonly ledger: FinanceLedgerService,
  ) {}

  // ---------------------------------------------------------------------------
  // Accounts CRUD
  // ---------------------------------------------------------------------------

  async listAccounts(ctx: ClinicContext, query: ListAccountsQueryDto) {
    return this.sql.withClient(async (client) => {
      const conditions: string[] = [];
      const params: unknown[] = [];

      if (query.type) {
        params.push(query.type);
        conditions.push(`a.account_type = $${params.length}`);
      }
      if (!query.includeInactive) {
        conditions.push(`a.active = TRUE`);
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const res = await client.query<AccountRow>(
        `SELECT a.id, a.name, a.account_type, a.bank_name, a.branch_name, a.account_number,
                a.od_limit::text, a.opening_balance::text, a.opening_balance_date,
                a.is_default, a.is_main_income, a.is_main_expense, a.active, a.created_at, a.updated_at,
                (
                  a.opening_balance
                  + COALESCE((
                    SELECT SUM(CASE WHEN t.direction = 'CREDIT' THEN t.amount ELSE -t.amount END)
                    FROM ${ctx.quotedSchema}.finance_transactions t
                    WHERE t.account_id = a.id
                  ), 0)
                )::numeric(14,2)::text AS current_balance,
                COALESCE((
                  SELECT SUM(c.amount)
                  FROM ${ctx.quotedSchema}.cheques c
                  WHERE c.account_id = a.id
                    AND c.direction = 'INCOMING'
                    AND c.status IN ('IN_HAND', 'DEPOSITED')
                ), 0)::numeric(14,2)::text AS pending_incoming_cheques
         FROM ${ctx.quotedSchema}.finance_accounts a
         ${where}
         ORDER BY a.account_type ASC, a.is_default DESC, a.active DESC, a.name ASC`,
        params,
      );
      return { items: res.rows.map(mapAccount) };
    });
  }

  async createAccount(ctx: ClinicContext, dto: CreateAccountDto) {
    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const shouldDefault = Boolean(dto.isDefault);
        if (shouldDefault) {
          await client.query(
            `UPDATE ${ctx.quotedSchema}.finance_accounts
             SET is_default = FALSE, updated_at = NOW()
             WHERE account_type = $1 AND is_default = TRUE`,
            [dto.accountType],
          );
        }

        const id = randomUUID();
        const openingDate = dto.openingBalanceDate
          ? dto.openingBalanceDate.slice(0, 10)
          : new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());

        await client.query(
          `INSERT INTO ${ctx.quotedSchema}.finance_accounts (
            id, name, account_type, bank_name, branch_name, account_number,
            od_limit, opening_balance, opening_balance_date, is_default,
            is_main_income, is_main_expense, active, created_by
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            $7::numeric(14,2), $8::numeric(14,2), $9::date, $10,
            $11, $12, TRUE, $13
          )`,
          [
            id,
            dto.name.trim(),
            dto.accountType,
            cleanOptional(dto.bankName),
            cleanOptional(dto.branchName),
            cleanOptional(dto.accountNumber),
            toNum(dto.odLimit ?? 0).toFixed(2),
            toNum(dto.openingBalance ?? 0).toFixed(2),
            openingDate,
            shouldDefault,
            Boolean(dto.isMainIncome),
            Boolean(dto.isMainExpense),
            ctx.userId,
          ],
        );

        await client.query('COMMIT');
        return this.getAccountById(ctx, id);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  async updateAccount(ctx: ClinicContext, id: string, dto: UpdateAccountDto) {
    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const existingRes = await client.query<{
          id: string;
          account_type: FinanceAccountType;
          is_default: boolean;
          active: boolean;
        }>(
          `SELECT id, account_type, is_default, active
           FROM ${ctx.quotedSchema}.finance_accounts
           WHERE id = $1`,
          [id],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw new NotFoundException('Finance account not found');
        }

        const nextActive = dto.active !== undefined ? dto.active : existing.active;
        let nextDefault = dto.isDefault !== undefined ? dto.isDefault : existing.is_default;
        if (!nextActive) {
          nextDefault = false;
        }
        if (nextDefault) {
          await client.query(
            `UPDATE ${ctx.quotedSchema}.finance_accounts
             SET is_default = FALSE, updated_at = NOW()
             WHERE account_type = $1 AND id <> $2 AND is_default = TRUE`,
            [existing.account_type, id],
          );
        }

        const sets: string[] = ['updated_at = NOW()', 'is_default = $2', 'active = $3'];
        const params: unknown[] = [id, nextDefault, nextActive];

        const pushField = (col: string, val: unknown, cast = '') => {
          params.push(val);
          sets.push(`${col} = $${params.length}${cast}`);
        };

        if (dto.name !== undefined) pushField('name', dto.name.trim());
        if (dto.bankName !== undefined) pushField('bank_name', cleanOptional(dto.bankName));
        if (dto.branchName !== undefined) pushField('branch_name', cleanOptional(dto.branchName));
        if (dto.accountNumber !== undefined) {
          pushField('account_number', cleanOptional(dto.accountNumber));
        }
        if (dto.odLimit !== undefined) {
          pushField('od_limit', toNum(dto.odLimit).toFixed(2), '::numeric(14,2)');
        }
        if (dto.openingBalance !== undefined) {
          pushField('opening_balance', toNum(dto.openingBalance).toFixed(2), '::numeric(14,2)');
        }
        if (dto.openingBalanceDate !== undefined) {
          pushField('opening_balance_date', dto.openingBalanceDate.slice(0, 10), '::date');
        }
        if (dto.isMainIncome !== undefined) {
          pushField('is_main_income', Boolean(dto.isMainIncome));
        }
        if (dto.isMainExpense !== undefined) {
          pushField('is_main_expense', Boolean(dto.isMainExpense));
        }

        await client.query(
          `UPDATE ${ctx.quotedSchema}.finance_accounts
           SET ${sets.join(', ')}
           WHERE id = $1`,
          params,
        );

        await client.query('COMMIT');
        return this.getAccountById(ctx, id);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  private async getAccountById(ctx: ClinicContext, id: string) {
    return this.sql.withClient(async (client) => {
      const res = await client.query<AccountRow>(
        `SELECT a.id, a.name, a.account_type, a.bank_name, a.branch_name, a.account_number,
                a.od_limit::text, a.opening_balance::text, a.opening_balance_date,
                a.is_default, a.is_main_income, a.is_main_expense, a.active, a.created_at, a.updated_at,
                (
                  a.opening_balance
                  + COALESCE((
                    SELECT SUM(CASE WHEN t.direction = 'CREDIT' THEN t.amount ELSE -t.amount END)
                    FROM ${ctx.quotedSchema}.finance_transactions t
                    WHERE t.account_id = a.id
                  ), 0)
                )::numeric(14,2)::text AS current_balance,
                COALESCE((
                  SELECT SUM(c.amount)
                  FROM ${ctx.quotedSchema}.cheques c
                  WHERE c.account_id = a.id
                    AND c.direction = 'INCOMING'
                    AND c.status IN ('IN_HAND', 'DEPOSITED')
                ), 0)::numeric(14,2)::text AS pending_incoming_cheques
         FROM ${ctx.quotedSchema}.finance_accounts a
         WHERE a.id = $1`,
        [id],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Finance account not found');
      }
      return mapAccount(res.rows[0]);
    });
  }

  // ---------------------------------------------------------------------------
  // Cheques Lifecycle
  // ---------------------------------------------------------------------------

  async listCheques(ctx: ClinicContext, query: ListChequesQueryDto) {
    return this.sql.withClient(async (client) => {
      const conditions: string[] = [];
      const params: unknown[] = [];

      if (query.direction) {
        params.push(query.direction);
        conditions.push(`c.direction = $${params.length}`);
      }
      if (query.status) {
        params.push(query.status);
        conditions.push(`c.status = $${params.length}`);
      }
      if (query.from) {
        params.push(query.from.slice(0, 10));
        conditions.push(`c.payable_date >= $${params.length}::date`);
      }
      if (query.to) {
        params.push(query.to.slice(0, 10));
        conditions.push(`c.payable_date <= $${params.length}::date`);
      }
      if (query.search?.trim()) {
        params.push(`%${query.search.trim()}%`);
        const idx = params.length;
        conditions.push(
          `(c.cheque_number ILIKE $${idx} OR c.party_name ILIKE $${idx} OR c.bank_name ILIKE $${idx} OR COALESCE(c.notes, '') ILIKE $${idx})`,
        );
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const itemsRes = await client.query<ChequeRow>(
        `SELECT c.id, c.cheque_number, c.direction, c.party_type, c.party_id, c.party_name,
                c.bank_name, c.payable_date, c.cheque_type, c.amount::text, c.status,
                c.account_id, a.name AS account_name,
                c.source_table, c.source_id, c.notes,
                c.deposited_at, c.cleared_at, c.bounced_at, c.created_by, c.created_at
         FROM ${ctx.quotedSchema}.cheques c
         LEFT JOIN ${ctx.quotedSchema}.finance_accounts a ON a.id = c.account_id
         ${where}
         ORDER BY c.created_at DESC`,
        params,
      );

      const summaryRes = await client.query<{
        total_incoming_value: string;
        in_hand_amount: string;
        in_hand_count: number;
        deposited_amount: string;
        deposited_count: number;
        cleared_count: number;
        bounced_count: number;
      }>(
        `SELECT
           COALESCE(SUM(amount) FILTER (WHERE direction = 'INCOMING'), 0)::numeric(14,2)::text AS total_incoming_value,
           COALESCE(SUM(amount) FILTER (WHERE status = 'IN_HAND'), 0)::numeric(14,2)::text AS in_hand_amount,
           COUNT(*) FILTER (WHERE status = 'IN_HAND')::int AS in_hand_count,
           COALESCE(SUM(amount) FILTER (WHERE status = 'DEPOSITED'), 0)::numeric(14,2)::text AS deposited_amount,
           COUNT(*) FILTER (WHERE status = 'DEPOSITED')::int AS deposited_count,
           COUNT(*) FILTER (WHERE status = 'CLEARED')::int AS cleared_count,
           COUNT(*) FILTER (WHERE status = 'BOUNCED')::int AS bounced_count
         FROM ${ctx.quotedSchema}.cheques`,
      );
      const s = summaryRes.rows[0];

      return {
        summary: {
          totalIncomingValue: toNum(s?.total_incoming_value),
          inHandAmount: toNum(s?.in_hand_amount),
          inHandCount: Number(s?.in_hand_count ?? 0),
          depositedAmount: toNum(s?.deposited_amount),
          depositedCount: Number(s?.deposited_count ?? 0),
          clearedCount: Number(s?.cleared_count ?? 0),
          bouncedCount: Number(s?.bounced_count ?? 0),
        },
        items: itemsRes.rows.map(mapCheque),
      };
    });
  }

  async createCheque(ctx: ClinicContext, dto: CreateChequeDto) {
    return this.sql.withClient(async (client) => {
      if (dto.accountId) {
        const acc = await client.query<{ id: string }>(
          `SELECT id FROM ${ctx.quotedSchema}.finance_accounts WHERE id = $1`,
          [dto.accountId],
        );
        if (!acc.rows[0]) {
          throw new NotFoundException('Target bank account not found');
        }
      }

      const id = randomUUID();
      await client.query(
        `INSERT INTO ${ctx.quotedSchema}.cheques (
          id, cheque_number, direction, party_type, party_id, party_name,
          bank_name, payable_date, cheque_type, amount, status, account_id,
          source_table, source_id, notes, created_by
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8::date, $9, $10::numeric(14,2), 'IN_HAND', $11,
          $12, $13, $14, $15
        )`,
        [
          id,
          dto.chequeNumber.trim(),
          dto.direction,
          dto.partyType,
          dto.partyId ?? null,
          dto.partyName.trim(),
          dto.bankName.trim(),
          dto.payableDate.slice(0, 10),
          dto.chequeType === 'OPEN' ? 'OPEN' : 'CROSSED',
          toNum(dto.amount).toFixed(2),
          dto.accountId ?? null,
          cleanOptional(dto.sourceTable),
          dto.sourceId ?? null,
          cleanOptional(dto.notes),
          ctx.userId,
        ],
      );
      return this.getChequeById(ctx, id);
    });
  }

  async depositCheque(ctx: ClinicContext, id: string, dto: DepositChequeDto) {
    await this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const chequeRes = await client.query<{ id: string; status: ChequeStatus; notes: string | null }>(
          `SELECT id, status, notes FROM ${ctx.quotedSchema}.cheques WHERE id = $1 FOR UPDATE`,
          [id],
        );
        const cheque = chequeRes.rows[0];
        if (!cheque) throw new NotFoundException('Cheque not found');
        if (cheque.status !== 'IN_HAND') {
          throw new ConflictException(`Cannot deposit a cheque in ${cheque.status} status`);
        }

        const accRes = await client.query<{ id: string; account_type: string; active: boolean }>(
          `SELECT id, account_type, active FROM ${ctx.quotedSchema}.finance_accounts WHERE id = $1`,
          [dto.accountId],
        );
        const acc = accRes.rows[0];
        if (!acc || !acc.active || acc.account_type !== 'BANK') {
          throw new BadRequestException('Select an active bank account to deposit this cheque');
        }

        const depositedAt = dto.depositedAt ? new Date(dto.depositedAt) : new Date();
        const notes = dto.notes?.trim()
          ? [cheque.notes, dto.notes.trim()].filter(Boolean).join(' | ')
          : cheque.notes;

        await client.query(
          `UPDATE ${ctx.quotedSchema}.cheques
           SET status = 'DEPOSITED', account_id = $2, deposited_at = $3, notes = $4
           WHERE id = $1`,
          [id, acc.id, depositedAt.toISOString(), notes],
        );
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
    return this.getChequeById(ctx, id);
  }

  async clearCheque(ctx: ClinicContext, id: string, dto: ClearChequeDto) {
    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const chequeRes = await client.query<ChequeRow>(
          `SELECT c.id, c.cheque_number, c.direction, c.party_type, c.party_id, c.party_name,
                  c.bank_name, c.payable_date, c.amount::text, c.status,
                  c.account_id, NULL::text AS account_name,
                  c.source_table, c.source_id, c.notes,
                  c.deposited_at, c.cleared_at, c.bounced_at, c.created_by, c.created_at
           FROM ${ctx.quotedSchema}.cheques c
           WHERE c.id = $1
           FOR UPDATE`,
          [id],
        );
        const cheque = chequeRes.rows[0];
        if (!cheque) throw new NotFoundException('Cheque not found');
        if (cheque.status === 'CLEARED') {
          throw new ConflictException('Cheque is already cleared');
        }
        if (cheque.status === 'BOUNCED') {
          throw new ConflictException('Cannot clear a bounced cheque');
        }

        const targetAccountId = dto.accountId ?? cheque.account_id;
        if (!targetAccountId) {
          throw new BadRequestException('Select a bank account to clear this cheque');
        }

        const accRes = await client.query<{ id: string; account_type: string; active: boolean }>(
          `SELECT id, account_type, active FROM ${ctx.quotedSchema}.finance_accounts WHERE id = $1`,
          [targetAccountId],
        );
        const acc = accRes.rows[0];
        if (!acc || !acc.active || acc.account_type !== 'BANK') {
          throw new BadRequestException('Select an active bank account to clear this cheque');
        }

        const clearedAt = dto.clearedAt ? new Date(dto.clearedAt) : new Date();
        const notes = dto.notes?.trim()
          ? [cheque.notes, dto.notes.trim()].filter(Boolean).join(' | ')
          : cheque.notes;

        await client.query(
          `UPDATE ${ctx.quotedSchema}.cheques
           SET status = 'CLEARED',
               account_id = $2,
               deposited_at = COALESCE(deposited_at, $3),
               cleared_at = $3,
               notes = $4
           WHERE id = $1`,
          [id, acc.id, clearedAt.toISOString(), notes],
        );

        await this.ledger.postTransaction(client, ctx.quotedSchema, {
          accountId: acc.id,
          txDate: clearedAt,
          txCategory: 'CHEQUE_CLEAR',
          direction: cheque.direction === 'INCOMING' ? 'CREDIT' : 'DEBIT',
          amount: toNum(cheque.amount),
          partyType: cheque.party_type,
          partyId: cheque.party_id,
          partyName: cheque.party_name,
          description: `${cheque.direction === 'INCOMING' ? 'Incoming' : 'Outgoing'} cheque cleared (#${cheque.cheque_number}, ${cheque.bank_name})`,
          externalReference: cheque.cheque_number,
          sourceTable: 'cheques',
          sourceId: cheque.id,
          createdBy: ctx.userId,
        });

        await client.query('COMMIT');
        return this.getChequeById(ctx, id);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  async bounceCheque(ctx: ClinicContext, id: string, dto: BounceChequeDto) {
    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const chequeRes = await client.query<ChequeRow>(
          `SELECT c.id, c.cheque_number, c.direction, c.party_type, c.party_id, c.party_name,
                  c.bank_name, c.payable_date, c.amount::text, c.status,
                  c.account_id, NULL::text AS account_name,
                  c.source_table, c.source_id, c.notes,
                  c.deposited_at, c.cleared_at, c.bounced_at, c.created_by, c.created_at
           FROM ${ctx.quotedSchema}.cheques c
           WHERE c.id = $1
           FOR UPDATE`,
          [id],
        );
        const cheque = chequeRes.rows[0];
        if (!cheque) throw new NotFoundException('Cheque not found');
        if (cheque.status === 'BOUNCED') {
          throw new ConflictException('Cheque is already marked bounced');
        }

        const bouncedAt = dto.bouncedAt ? new Date(dto.bouncedAt) : new Date();
        const reasonNote = dto.reason?.trim() ? `Bounced: ${dto.reason.trim()}` : null;
        const notes = reasonNote
          ? [cheque.notes, reasonNote].filter(Boolean).join(' | ')
          : cheque.notes;

        await client.query(
          `UPDATE ${ctx.quotedSchema}.cheques
           SET status = 'BOUNCED', bounced_at = $2, notes = $3
           WHERE id = $1`,
          [id, bouncedAt.toISOString(), notes],
        );

        // Only reverse bank balance if the cheque had previously been cleared.
        if (cheque.status === 'CLEARED' && cheque.account_id) {
          await this.ledger.postTransaction(client, ctx.quotedSchema, {
            accountId: cheque.account_id,
            txDate: bouncedAt,
            txCategory: 'REVERSAL',
            direction: cheque.direction === 'INCOMING' ? 'DEBIT' : 'CREDIT',
            amount: toNum(cheque.amount),
            partyType: cheque.party_type,
            partyId: cheque.party_id,
            partyName: cheque.party_name,
            description: `Reversal of bounced cheque (#${cheque.cheque_number})${dto.reason?.trim() ? ` — ${dto.reason.trim()}` : ''}`,
            externalReference: cheque.cheque_number,
            sourceTable: 'cheques',
            sourceId: cheque.id,
            createdBy: ctx.userId,
          });
        }

        // Preserve bounced outgoing cheque records so clinic staff clearly see them in history,
        // while marking status='BOUNCED' so paid/outstanding balances are restored automatically.
        if (cheque.direction === 'OUTGOING' && cheque.source_id) {
          if (cheque.source_table === 'supplier_payments') {
            await client.query(
              `UPDATE ${ctx.quotedSchema}.supplier_payments
               SET status = 'BOUNCED'
               WHERE id = $1`,
              [cheque.source_id],
            );
          } else if (cheque.source_table === 'doctor_fee_payouts') {
            await client.query(
              `UPDATE ${ctx.quotedSchema}.doctor_fee_payouts
               SET status = 'BOUNCED'
               WHERE id = $1`,
              [cheque.source_id],
            );
          }
        }

        await client.query('COMMIT');
        return this.getChequeById(ctx, id);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  private async getChequeById(ctx: ClinicContext, id: string) {
    return this.sql.withClient(async (client) => {
      const res = await client.query<ChequeRow>(
        `SELECT c.id, c.cheque_number, c.direction, c.party_type, c.party_id, c.party_name,
                c.bank_name, c.payable_date, c.cheque_type, c.amount::text, c.status,
                c.account_id, a.name AS account_name,
                c.source_table, c.source_id, c.notes,
                c.deposited_at, c.cleared_at, c.bounced_at, c.created_by, c.created_at
         FROM ${ctx.quotedSchema}.cheques c
         LEFT JOIN ${ctx.quotedSchema}.finance_accounts a ON a.id = c.account_id
         WHERE c.id = $1`,
        [id],
      );
      if (!res.rows[0]) throw new NotFoundException('Cheque not found');
      return mapCheque(res.rows[0]);
    });
  }

  // ---------------------------------------------------------------------------
  // Global Outstanding Summary
  // ---------------------------------------------------------------------------

  async getOutstanding(ctx: ClinicContext) {
    return this.sql.withClient(async (client) => {
      const [invRes, grnRes, docRes, labRes] = await Promise.all([
        client.query<{
          id: string;
          invoice_number: string | null;
          status: string;
          patient_id: string;
          patient_name: string;
          patient_number: string;
          invoice_total: string;
          paid_net: string;
          credits: string;
          balance: string;
          issued_at: Date | null;
          created_at: Date;
        }>(
          `SELECT * FROM (
             SELECT i.id,
                    i.invoice_number,
                    i.status,
                    p.id AS patient_id,
                    p.full_name AS patient_name,
                    p.patient_number,
                    i.invoice_total::text,
                    (
                      COALESCE((SELECT SUM(pm.amount) FROM ${ctx.quotedSchema}.payments pm WHERE pm.invoice_id = i.id), 0)
                      - COALESCE((
                        SELECT SUM(r.amount)
                        FROM ${ctx.quotedSchema}.payment_refunds r
                        JOIN ${ctx.quotedSchema}.payments pm ON pm.id = r.payment_id
                        WHERE pm.invoice_id = i.id
                      ), 0)
                    )::numeric(14,2)::text AS paid_net,
                    COALESCE((SELECT SUM(cn.amount) FROM ${ctx.quotedSchema}.invoice_credit_notes cn WHERE cn.invoice_id = i.id), 0)::numeric(14,2)::text AS credits,
                    (
                      i.invoice_total
                      - COALESCE((SELECT SUM(cn.amount) FROM ${ctx.quotedSchema}.invoice_credit_notes cn WHERE cn.invoice_id = i.id), 0)
                      - (
                        COALESCE((SELECT SUM(pm.amount) FROM ${ctx.quotedSchema}.payments pm WHERE pm.invoice_id = i.id), 0)
                        - COALESCE((
                          SELECT SUM(r.amount)
                          FROM ${ctx.quotedSchema}.payment_refunds r
                          JOIN ${ctx.quotedSchema}.payments pm ON pm.id = r.payment_id
                          WHERE pm.invoice_id = i.id
                        ), 0)
                      )
                    )::numeric(14,2) AS balance,
                    i.issued_at,
                    i.created_at
             FROM ${ctx.quotedSchema}.invoices i
             JOIN ${ctx.quotedSchema}.patients p ON p.id = i.patient_id
             WHERE i.status IN ('ISSUED', 'DRAFT')
           ) sub
           WHERE sub.balance > 0
           ORDER BY COALESCE(sub.issued_at, sub.created_at) DESC
           LIMIT 500`,
        ),
        client.query<{
          id: string;
          grn_number: string;
          supplier_id: string;
          supplier_name: string;
          total_amount: string;
          paid_amount: string;
          balance: string;
          created_at: Date;
        }>(
          `SELECT * FROM (
             SELECT g.id,
                    g.grn_number,
                    s.id AS supplier_id,
                    s.name AS supplier_name,
                    g.total_amount::text,
                    COALESCE((
                      SELECT SUM(sp.amount)
                      FROM ${ctx.quotedSchema}.supplier_payments sp
                      WHERE sp.grn_id = g.id AND sp.status <> 'BOUNCED'
                    ), 0)::numeric(14,2)::text AS paid_amount,
                    (
                      g.total_amount
                      - COALESCE((
                        SELECT SUM(sp.amount)
                        FROM ${ctx.quotedSchema}.supplier_payments sp
                        WHERE sp.grn_id = g.id AND sp.status <> 'BOUNCED'
                      ), 0)
                    )::numeric(14,2) AS balance,
                    g.created_at
             FROM ${ctx.quotedSchema}.grns g
             JOIN ${ctx.quotedSchema}.suppliers s ON s.id = g.supplier_id
           ) sub
           WHERE sub.balance > 0
           ORDER BY sub.created_at DESC
           LIMIT 500`,
        ),
        client.query<{
          doctor_id: string;
          doctor_name: string;
          specialization: string;
          earned_fee: string;
          paid_amount: string;
          balance: string;
        }>(
          `WITH earned AS (
             SELECT s.doctor_id,
                    COALESCE(SUM(ii.line_total), 0)::numeric(14,2) AS earned_fee
             FROM ${ctx.quotedSchema}.consultation_sessions s
             JOIN ${ctx.quotedSchema}.appointments a ON a.session_id = s.id
             JOIN ${ctx.quotedSchema}.invoices i ON i.appointment_id = a.id AND i.status = 'ISSUED'
             JOIN ${ctx.quotedSchema}.invoice_items ii ON ii.invoice_id = i.id
             LEFT JOIN ${ctx.quotedSchema}.billing_services bs ON bs.id = ii.service_id
             WHERE UPPER(COALESCE(bs.code, '')) = 'DOC_CONSULT'
                OR (bs.id IS NULL AND ii.description ILIKE '%doctor%' AND ii.description ILIKE '%consult%')
             GROUP BY s.doctor_id
           ),
           paid AS (
             SELECT doctor_id,
                    COALESCE(SUM(amount), 0)::numeric(14,2) AS paid_amount
             FROM ${ctx.quotedSchema}.doctor_fee_payouts
             WHERE status <> 'BOUNCED'
             GROUP BY doctor_id
           )
           SELECT d.id AS doctor_id,
                  d.display_name AS doctor_name,
                  COALESCE(d.specialization_name, d.specialization, '') AS specialization,
                  COALESCE(e.earned_fee, 0)::numeric(14,2)::text AS earned_fee,
                  COALESCE(p.paid_amount, 0)::numeric(14,2)::text AS paid_amount,
                  (COALESCE(e.earned_fee, 0) - COALESCE(p.paid_amount, 0))::numeric(14,2)::text AS balance
           FROM ${ctx.quotedSchema}.doctors d
           LEFT JOIN earned e ON e.doctor_id = d.id
           LEFT JOIN paid p ON p.doctor_id = d.id
           WHERE (COALESCE(e.earned_fee, 0) - COALESCE(p.paid_amount, 0)) > 0
           ORDER BY balance DESC`,
        ),
        client.query<{
          id: string;
          expense_date: Date | string;
          expense_type: string;
          title: string;
          vendor_name: string | null;
          invoice_ref_no: string | null;
          amount: string;
          payment_method: string;
        }>(
          `SELECT id, expense_date, expense_type, title, vendor_name, invoice_ref_no,
                  amount::text, payment_method
           FROM ${ctx.quotedSchema}.lab_expenses
           WHERE payment_status = 'PENDING' AND amount > 0
           ORDER BY expense_date DESC, created_at DESC`,
        ),
      ]);

      const invoiceItems = invRes.rows.map((r) => ({
        id: r.id,
        invoiceNumber: r.invoice_number,
        status: r.status,
        patientId: r.patient_id,
        patientName: r.patient_name,
        patientNumber: r.patient_number,
        invoiceTotal: toNum(r.invoice_total),
        paidNet: toNum(r.paid_net),
        credits: toNum(r.credits),
        balance: toNum(r.balance),
        date: (r.issued_at ?? r.created_at).toISOString(),
      }));

      const supplierItems = grnRes.rows.map((r) => ({
        id: r.id,
        grnNumber: r.grn_number,
        supplierId: r.supplier_id,
        supplierName: r.supplier_name,
        totalAmount: toNum(r.total_amount),
        paidAmount: toNum(r.paid_amount),
        balance: toNum(r.balance),
        createdAt: r.created_at.toISOString(),
      }));

      const doctorItems = docRes.rows.map((r) => ({
        doctorId: r.doctor_id,
        doctorName: r.doctor_name,
        specialization: r.specialization,
        earnedFee: toNum(r.earned_fee),
        paidAmount: toNum(r.paid_amount),
        balance: toNum(r.balance),
      }));

      const labItems = labRes.rows.map((r) => ({
        id: r.id,
        expenseDate: toDateOnly(r.expense_date),
        expenseType: r.expense_type,
        title: r.title,
        vendorName: r.vendor_name,
        invoiceRefNo: r.invoice_ref_no,
        amount: toNum(r.amount),
        paymentMethod: r.payment_method,
      }));

      const totalReceivables = round2(invoiceItems.reduce((sum, i) => sum + i.balance, 0));
      const supplierPayables = round2(supplierItems.reduce((sum, i) => sum + i.balance, 0));
      const doctorPayables = round2(doctorItems.reduce((sum, i) => sum + i.balance, 0));
      const labPayables = round2(labItems.reduce((sum, i) => sum + i.amount, 0));
      const totalPayables = round2(supplierPayables + doctorPayables + labPayables);

      return {
        summary: {
          totalReceivables,
          totalPayables,
          supplierPayables,
          doctorPayables,
          labPayables,
          netPosition: round2(totalReceivables - totalPayables),
        },
        receivables: {
          total: totalReceivables,
          count: invoiceItems.length,
          items: invoiceItems,
        },
        payables: {
          suppliers: {
            total: supplierPayables,
            count: supplierItems.length,
            items: supplierItems,
          },
          doctors: {
            total: doctorPayables,
            count: doctorItems.length,
            items: doctorItems,
          },
          labExpenses: {
            total: labPayables,
            count: labItems.length,
            items: labItems,
          },
        },
      };
    });
  }
}
