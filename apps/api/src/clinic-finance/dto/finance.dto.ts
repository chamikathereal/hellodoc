import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export const FINANCE_ACCOUNT_TYPES = ['CASH', 'BANK'] as const;
export type FinanceAccountType = (typeof FINANCE_ACCOUNT_TYPES)[number];

export const FINANCE_TX_CATEGORIES = [
  'RECEIPT',
  'REFUND',
  'SUPPLIER_PAYMENT',
  'DOCTOR_PAYOUT',
  'LAB_EXPENSE',
  'TRANSFER_IN',
  'TRANSFER_OUT',
  'CHEQUE_CLEAR',
  'ADJUSTMENT',
  'REVERSAL',
] as const;
export type FinanceTxCategory = (typeof FINANCE_TX_CATEGORIES)[number];

export const FINANCE_DIRECTIONS = ['CREDIT', 'DEBIT'] as const;
export type FinanceDirection = (typeof FINANCE_DIRECTIONS)[number];

export const FINANCE_PARTY_TYPES = ['PATIENT', 'SUPPLIER', 'DOCTOR', 'OTHER'] as const;
export type FinancePartyType = (typeof FINANCE_PARTY_TYPES)[number];

export const CHEQUE_DIRECTIONS = ['INCOMING', 'OUTGOING'] as const;
export type ChequeDirection = (typeof CHEQUE_DIRECTIONS)[number];

export const CHEQUE_STATUSES = ['IN_HAND', 'DEPOSITED', 'CLEARED', 'BOUNCED'] as const;
export type ChequeStatus = (typeof CHEQUE_STATUSES)[number];

export const CHEQUE_TYPES = ['OPEN', 'CROSSED'] as const;
export type ChequeType = (typeof CHEQUE_TYPES)[number];

export class ListAccountsQueryDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(FINANCE_ACCOUNT_TYPES)
  type?: FinanceAccountType;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  includeInactive?: boolean;
}

export class CreateAccountDto {
  @IsString()
  @IsNotEmpty({ message: 'Account name is required' })
  @MaxLength(120)
  name!: string;

  @IsIn(FINANCE_ACCOUNT_TYPES, { message: 'Account type must be CASH or BANK' })
  accountType!: FinanceAccountType;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(120)
  bankName?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(120)
  branchName?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(80)
  accountNumber?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Overdraft limit cannot be negative' })
  odLimit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  openingBalance?: number;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  openingBalanceDate?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  isMainIncome?: boolean;

  @IsOptional()
  @IsBoolean()
  isMainExpense?: boolean;
}

export class UpdateAccountDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(120)
  bankName?: string | null;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(120)
  branchName?: string | null;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(80)
  accountNumber?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Overdraft limit cannot be negative' })
  odLimit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  openingBalance?: number;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  openingBalanceDate?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  isMainIncome?: boolean;

  @IsOptional()
  @IsBoolean()
  isMainExpense?: boolean;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class LedgerQueryDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID('4')
  accountId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(FINANCE_ACCOUNT_TYPES)
  accountType?: FinanceAccountType;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  from?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  to?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(FINANCE_TX_CATEGORIES)
  category?: FinanceTxCategory;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(FINANCE_DIRECTIONS)
  direction?: FinanceDirection;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class CreateTransferDto {
  @IsUUID('4', { message: 'Select a valid source account' })
  fromAccountId!: string;

  @IsUUID('4', { message: 'Select a valid destination account' })
  toAccountId!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Transfer amount must be greater than 0' })
  amount!: number;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  txDate?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(120)
  referenceNo?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class CreateAdjustmentDto {
  @IsUUID('4', { message: 'Select a valid account' })
  accountId!: string;

  @IsIn(FINANCE_DIRECTIONS, { message: 'Direction must be CREDIT or DEBIT' })
  direction!: FinanceDirection;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Adjustment amount must be greater than 0' })
  amount!: number;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  txDate?: string;

  @IsString()
  @IsNotEmpty({ message: 'Description is required' })
  @MaxLength(300)
  description!: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(120)
  referenceNo?: string;
}

export class CreateReconciliationDto {
  @IsUUID('4', { message: 'Select a valid account' })
  accountId!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Counted amount cannot be negative' })
  countedAmount!: number;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class LatestReconciliationQueryDto {
  @IsUUID('4', { message: 'Select a valid account' })
  accountId!: string;
}

export class ListChequesQueryDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(CHEQUE_DIRECTIONS)
  direction?: ChequeDirection;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(CHEQUE_STATUSES)
  status?: ChequeStatus;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  from?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  to?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class CreateChequeDto {
  @IsString()
  @IsNotEmpty({ message: 'Cheque number is required' })
  @MaxLength(80)
  chequeNumber!: string;

  @IsIn(CHEQUE_DIRECTIONS, { message: 'Direction must be INCOMING or OUTGOING' })
  direction!: ChequeDirection;

  @IsIn(FINANCE_PARTY_TYPES, { message: 'Select a valid party type' })
  partyType!: FinancePartyType;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID('4')
  partyId?: string | null;

  @IsString()
  @IsNotEmpty({ message: 'Party name is required' })
  @MaxLength(160)
  partyName!: string;

  @IsString()
  @IsNotEmpty({ message: 'Bank name is required' })
  @MaxLength(120)
  bankName!: string;

  @IsISO8601()
  payableDate!: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(CHEQUE_TYPES, { message: 'Cheque type must be OPEN or CROSSED' })
  chequeType?: ChequeType;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Cheque amount must be greater than 0' })
  amount!: number;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID('4')
  accountId?: string | null;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(80)
  sourceTable?: string | null;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID('4')
  sourceId?: string | null;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(500)
  notes?: string | null;
}

export class DepositChequeDto {
  @IsUUID('4', { message: 'Select a valid bank account' })
  accountId!: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  depositedAt?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class ClearChequeDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID('4')
  accountId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  clearedAt?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class BounceChequeDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  bouncedAt?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export const CASH_BOOK_DENOMINATIONS = [5000, 2000, 1000, 500, 100, 50, 20] as const;

export class CashBookQueryDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Invalid date format' })
  date?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID('4', { message: 'Invalid cash drawer' })
  accountId?: string;
}

export class CloseCashBookDto {
  @IsUUID('4', { message: 'Invalid cash drawer' })
  accountId!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Invalid date format' })
  date!: string;

  @IsObject({ message: 'Invalid cash counts' })
  denominations!: Record<string, number>;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class ReopenCashBookDto {
  @IsUUID('4', { message: 'Invalid cash drawer' })
  accountId!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Invalid date format' })
  date!: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(500)
  reason?: string;
}
