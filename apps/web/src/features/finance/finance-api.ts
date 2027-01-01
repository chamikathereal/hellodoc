import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type FinanceAccountType = 'CASH' | 'BANK';
export type FinanceDirection = 'CREDIT' | 'DEBIT';
export type FinanceTxCategory =
  | 'RECEIPT'
  | 'REFUND'
  | 'SUPPLIER_PAYMENT'
  | 'DOCTOR_PAYOUT'
  | 'LAB_EXPENSE'
  | 'TRANSFER_IN'
  | 'TRANSFER_OUT'
  | 'CHEQUE_CLEAR'
  | 'ADJUSTMENT'
  | 'REVERSAL';

export type FinanceAccount = {
  id: string;
  name: string;
  accountType: FinanceAccountType;
  bankName: string | null;
  branchName: string | null;
  accountNumber: string | null;
  odLimit: number;
  openingBalance: number;
  openingBalanceDate: string;
  isDefault: boolean;
  isMainIncome: boolean;
  isMainExpense: boolean;
  active: boolean;
  currentBalance: number;
  availableBalance: number;
  pendingIncomingCheques: number;
  createdAt: string;
  updatedAt: string;
};

export type CreateFinanceAccountInput = {
  name: string;
  accountType: FinanceAccountType;
  bankName?: string;
  branchName?: string;
  accountNumber?: string;
  odLimit?: number;
  openingBalance?: number;
  openingBalanceDate?: string;
  isDefault?: boolean;
  isMainIncome?: boolean;
  isMainExpense?: boolean;
};

export type UpdateFinanceAccountInput = Partial<
  Omit<CreateFinanceAccountInput, 'accountType'>
> & {
  active?: boolean;
};

export type FinanceLedgerItem = {
  id: string;
  referenceNo: string;
  accountId: string;
  accountName: string;
  accountType: FinanceAccountType;
  txDate: string;
  txCategory: FinanceTxCategory;
  direction: FinanceDirection;
  amount: number;
  partyType: string | null;
  partyId: string | null;
  partyName: string | null;
  description: string;
  externalReference: string | null;
  sourceTable: string | null;
  sourceId: string | null;
  transferGroupId: string | null;
  createdBy: string;
  createdAt: string;
  balanceAfter: number;
};

export type FinanceLedgerResponse = {
  timezone: string;
  from: string;
  to: string;
  openingBalance: number;
  totalCredit: number;
  totalDebit: number;
  netMovement: number;
  closingBalance: number;
  cashFlowSeries: Array<{ date: string; credit: number; debit: number }>;
  items: FinanceLedgerItem[];
};

export type LedgerParams = {
  accountId?: string;
  accountType?: FinanceAccountType;
  from?: string;
  to?: string;
  category?: FinanceTxCategory;
  direction?: FinanceDirection;
  search?: string;
};

export type ReconciliationRecord = {
  id: string;
  accountId: string;
  countedAmount: number;
  bookBalance: number;
  variance: number;
  notes: string | null;
  countedAt: string;
  countedBy: string;
};

export type LatestReconciliationResponse = {
  latest: ReconciliationRecord | null;
  currentBookBalance: number;
  reconciliationRequired: boolean;
};

export type ChequeDirection = 'INCOMING' | 'OUTGOING';
export type ChequeStatus = 'IN_HAND' | 'DEPOSITED' | 'CLEARED' | 'BOUNCED';
export type ChequeType = 'OPEN' | 'CROSSED';

export type ChequeItem = {
  id: string;
  chequeNumber: string;
  direction: ChequeDirection;
  partyType: 'PATIENT' | 'SUPPLIER' | 'DOCTOR' | 'OTHER';
  partyId: string | null;
  partyName: string;
  bankName: string;
  payableDate: string;
  chequeType: ChequeType;
  amount: number;
  status: ChequeStatus;
  accountId: string | null;
  accountName: string | null;
  sourceTable: string | null;
  sourceId: string | null;
  notes: string | null;
  depositedAt: string | null;
  clearedAt: string | null;
  bouncedAt: string | null;
  createdBy: string;
  createdAt: string;
};

export type ChequesResponse = {
  summary: {
    totalIncomingValue: number;
    inHandAmount: number;
    inHandCount: number;
    depositedAmount: number;
    depositedCount: number;
    clearedCount: number;
    bouncedCount: number;
  };
  items: ChequeItem[];
};

export type OutstandingResponse = {
  summary: {
    totalReceivables: number;
    totalPayables: number;
    supplierPayables: number;
    doctorPayables: number;
    labPayables: number;
    netPosition: number;
  };
  receivables: {
    total: number;
    count: number;
    items: Array<{
      id: string;
      invoiceNumber: string | null;
      status: string;
      patientId: string;
      patientName: string;
      patientNumber: string;
      invoiceTotal: number;
      paidNet: number;
      credits: number;
      balance: number;
      date: string;
    }>;
  };
  payables: {
    suppliers: {
      total: number;
      count: number;
      items: Array<{
        id: string;
        grnNumber: string;
        supplierId: string;
        supplierName: string;
        totalAmount: number;
        paidAmount: number;
        balance: number;
        createdAt: string;
      }>;
    };
    doctors: {
      total: number;
      count: number;
      items: Array<{
        doctorId: string;
        doctorName: string;
        specialization: string;
        earnedFee: number;
        paidAmount: number;
        balance: number;
      }>;
    };
    labExpenses: {
      total: number;
      count: number;
      items: Array<{
        id: string;
        expenseDate: string;
        expenseType: string;
        title: string;
        vendorName: string | null;
        invoiceRefNo: string | null;
        amount: number;
        paymentMethod: string;
      }>;
    };
  };
};

export const FINANCE_ACCOUNTS_QUERY_KEY = ['finance-accounts'] as const;
export const FINANCE_LEDGER_QUERY_KEY = ['finance-ledger'] as const;
export const FINANCE_CHEQUES_QUERY_KEY = ['finance-cheques'] as const;
export const FINANCE_OUTSTANDING_QUERY_KEY = ['finance-outstanding'] as const;
export const FINANCE_RECON_QUERY_KEY = ['finance-recon'] as const;

export function listFinanceAccounts(params?: {
  type?: FinanceAccountType;
  includeInactive?: boolean;
}) {
  const sp = new URLSearchParams();
  if (params?.type) sp.set('type', params.type);
  if (params?.includeInactive) sp.set('includeInactive', 'true');
  const qs = sp.toString();
  return api<{ items: FinanceAccount[] }>(
    `/clinic/finance/accounts${qs ? `?${qs}` : ''}`,
    { toast: false },
  );
}

export function createFinanceAccount(input: CreateFinanceAccountInput) {
  return api<FinanceAccount>('/clinic/finance/accounts', {
    method: 'POST',
    json: input,
  });
}

export function updateFinanceAccount(id: string, input: UpdateFinanceAccountInput) {
  return api<FinanceAccount>(`/clinic/finance/accounts/${id}`, {
    method: 'PATCH',
    json: input,
  });
}

export function getFinanceLedger(params: LedgerParams) {
  const sp = new URLSearchParams();
  if (params.accountId) sp.set('accountId', params.accountId);
  if (params.accountType) sp.set('accountType', params.accountType);
  if (params.from) sp.set('from', params.from);
  if (params.to) sp.set('to', params.to);
  if (params.category) sp.set('category', params.category);
  if (params.direction) sp.set('direction', params.direction);
  if (params.search) sp.set('search', params.search);
  const qs = sp.toString();
  return api<FinanceLedgerResponse>(`/clinic/finance/ledger${qs ? `?${qs}` : ''}`, {
    toast: false,
  });
}

export function createTransfer(input: {
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  txDate?: string;
  referenceNo?: string;
  notes?: string;
}) {
  return api('/clinic/finance/transfers', { method: 'POST', json: input });
}

export function createAdjustment(input: {
  accountId: string;
  direction: FinanceDirection;
  amount: number;
  txDate?: string;
  description: string;
  referenceNo?: string;
}) {
  return api('/clinic/finance/adjustments', { method: 'POST', json: input });
}

export function createReconciliation(input: {
  accountId: string;
  countedAmount: number;
  notes?: string;
}) {
  return api<ReconciliationRecord & { reconciliationRequired: boolean }>(
    '/clinic/finance/reconciliations',
    { method: 'POST', json: input },
  );
}

export function getLatestReconciliation(accountId: string) {
  return api<LatestReconciliationResponse>(
    `/clinic/finance/reconciliations/latest?accountId=${encodeURIComponent(accountId)}`,
    { toast: false },
  );
}

export function listReconciliations(accountId: string) {
  return api<{ items: ReconciliationRecord[] }>(
    `/clinic/finance/reconciliations?accountId=${encodeURIComponent(accountId)}`,
    { toast: false },
  );
}

export function listCheques(params?: {
  direction?: ChequeDirection;
  status?: ChequeStatus;
  from?: string;
  to?: string;
  search?: string;
}) {
  const sp = new URLSearchParams();
  if (params?.direction) sp.set('direction', params.direction);
  if (params?.status) sp.set('status', params.status);
  if (params?.from) sp.set('from', params.from);
  if (params?.to) sp.set('to', params.to);
  if (params?.search) sp.set('search', params.search);
  const qs = sp.toString();
  return api<ChequesResponse>(`/clinic/finance/cheques${qs ? `?${qs}` : ''}`, {
    toast: false,
  });
}

export function createCheque(input: {
  chequeNumber: string;
  direction: ChequeDirection;
  partyType: 'PATIENT' | 'SUPPLIER' | 'DOCTOR' | 'OTHER';
  partyId?: string;
  partyName: string;
  bankName: string;
  payableDate: string;
  chequeType?: ChequeType;
  amount: number;
  accountId?: string;
  notes?: string;
}) {
  return api<ChequeItem>('/clinic/finance/cheques', { method: 'POST', json: input });
}

export function depositCheque(id: string, input: { accountId: string; notes?: string }) {
  return api<ChequeItem>(`/clinic/finance/cheques/${id}/deposit`, { method: 'POST', json: input });
}

export function clearCheque(id: string, input: { accountId?: string; notes?: string }) {
  return api<ChequeItem>(`/clinic/finance/cheques/${id}/clear`, { method: 'POST', json: input });
}

export function bounceCheque(id: string, input: { reason?: string }) {
  return api<ChequeItem>(`/clinic/finance/cheques/${id}/bounce`, { method: 'POST', json: input });
}

export function getOutstanding() {
  return api<OutstandingResponse>('/clinic/finance/outstanding', { toast: false });
}

export function useFinanceAccounts(options?: { includeInactive?: boolean }) {
  return useQuery({
    queryKey: [...FINANCE_ACCOUNTS_QUERY_KEY, options?.includeInactive ? 'all' : 'active'],
    queryFn: () => listFinanceAccounts({ includeInactive: options?.includeInactive }),
    staleTime: 15_000,
  });
}

export function useFinanceLedger(params: LedgerParams, enabled = true) {
  return useQuery({
    queryKey: [...FINANCE_LEDGER_QUERY_KEY, params],
    queryFn: () => getFinanceLedger(params),
    enabled,
    staleTime: 10_000,
  });
}

export function useLatestReconciliation(accountId: string | undefined) {
  return useQuery({
    queryKey: [...FINANCE_RECON_QUERY_KEY, accountId],
    queryFn: () => getLatestReconciliation(accountId!),
    enabled: Boolean(accountId),
    staleTime: 10_000,
  });
}

export function useReconciliationHistory(
  accountId: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: [...FINANCE_RECON_QUERY_KEY, 'history', accountId],
    queryFn: () => listReconciliations(accountId!),
    enabled: Boolean(accountId) && enabled,
    staleTime: 10_000,
  });
}

export function useCheques(params?: {
  direction?: ChequeDirection;
  status?: ChequeStatus;
  search?: string;
}) {
  return useQuery({
    queryKey: [...FINANCE_CHEQUES_QUERY_KEY, params ?? {}],
    queryFn: () => listCheques(params),
    staleTime: 10_000,
  });
}

export type CatalogBank = {
  id: string;
  name: string;
  logoUrl: string | null;
};

export const CLINIC_BANKS_QUERY_KEY = ['clinic-catalog', 'banks'] as const;

export function listClinicBanks() {
  return api<CatalogBank[]>('/clinic/catalog/banks');
}

export function useClinicBanks() {
  return useQuery({
    queryKey: CLINIC_BANKS_QUERY_KEY,
    queryFn: listClinicBanks,
    staleTime: 5 * 60_000,
  });
}

export function useOutstanding() {
  return useQuery({
    queryKey: FINANCE_OUTSTANDING_QUERY_KEY,
    queryFn: () => getOutstanding(),
    staleTime: 15_000,
  });
}

export function useInvalidateFinanceAccounts() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: FINANCE_ACCOUNTS_QUERY_KEY });
}

export function useInvalidateAllFinance() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: FINANCE_ACCOUNTS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: FINANCE_LEDGER_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: FINANCE_CHEQUES_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: FINANCE_OUTSTANDING_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: FINANCE_RECON_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: FINANCE_CASH_BOOK_QUERY_KEY }),
    ]);
}

export function defaultAccountIdForMethod(
  accounts: FinanceAccount[] | undefined,
  method: string,
  flow?: 'IN' | 'OUT',
): string {
  if (!accounts || accounts.length === 0) return '';
  const active = accounts.filter((a) => a.active);
  const preferredType: FinanceAccountType =
    method.trim().toUpperCase() === 'CASH' ? 'CASH' : 'BANK';
  const typed = active.filter((a) => a.accountType === preferredType);
  const flowMatches =
    flow === 'IN'
      ? typed.filter((a) => a.isMainIncome)
      : flow === 'OUT'
        ? typed.filter((a) => a.isMainExpense)
        : [];

  const match =
    flowMatches.find((a) => a.isDefault) ??
    flowMatches[0] ??
    typed.find((a) => a.isDefault) ??
    typed[0] ??
    active.find((a) => a.isDefault) ??
    active[0];
  return match?.id ?? '';
}

export function formatAmount(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '0.00';
  return n.toLocaleString('en-LK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatLkr(value: number | string | null | undefined): string {
  return `LKR ${formatAmount(value)}`;
}

export function formatLkrCompact(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return 'LKR 0.00';
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);

  const fmt = (num: number, suffix: string) => {
    const rounded = num >= 100 ? num.toFixed(0) : num >= 10 ? num.toFixed(1) : num.toFixed(2);
    return `${sign}LKR ${rounded.replace(/\.0+$|(\.\d*[1-9])0+$/, '$1')}${suffix}`;
  };

  if (abs >= 1_000_000_000) return fmt(abs / 1_000_000_000, 'B');
  if (abs >= 1_000_000) return fmt(abs / 1_000_000, 'M');
  if (abs >= 100_000) return fmt(abs / 1_000, 'K');
  return `${sign}LKR ${formatAmount(abs)}`;
}

export function startOfMonthStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const TX_CATEGORY_LABELS: Record<FinanceTxCategory, string> = {
  RECEIPT: 'Receipt',
  REFUND: 'Refund',
  SUPPLIER_PAYMENT: 'Supplier Payment',
  DOCTOR_PAYOUT: 'Doctor Payout',
  LAB_EXPENSE: 'Lab Expense',
  TRANSFER_IN: 'Transfer In',
  TRANSFER_OUT: 'Transfer Out',
  CHEQUE_CLEAR: 'Cheque Cleared',
  ADJUSTMENT: 'Adjustment',
  REVERSAL: 'Reversal',
};

// ─────────────────────────────────────────────────────────────────────────────
// Daily Cash Book
// ─────────────────────────────────────────────────────────────────────────────

export const CASH_BOOK_DENOMINATIONS = [5000, 2000, 1000, 500, 100, 50, 20] as const;

export const FINANCE_CASH_BOOK_QUERY_KEY = ['finance', 'cash-book'] as const;

export type CashBookBill = {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  invoiceType: string | null;
  receiptNumber: string;
  patientRef: string;
  patientName: string;
  amount: number;
  receivedAt: string;
};

export type CashBookCardOrBankBill = CashBookBill & {
  cardType?: 'VISA' | 'MASTER' | 'AMEX' | 'OTHER' | null;
  bankName: string | null;
  accountName: string | null;
  accountNumber: string | null;
  externalReference: string | null;
};

export type CashBookChequeBill = {
  id: string;
  chequeNumber: string;
  partyName: string;
  bankName: string;
  payableDate: string;
  chequeType: string;
  amount: number;
  status: 'IN_HAND' | 'DEPOSITED' | 'CLEARED' | 'BOUNCED';
  accountName: string | null;
  accountType: 'CASH' | 'BANK' | null;
};

export type CashBookSettledPreviousBill = {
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
};

export type CashBookCreditBill = {
  id: string;
  invoiceNumber: string;
  invoiceType: string | null;
  patientRef: string;
  patientName: string;
  invoiceTotal: number;
  paidAmount: number;
  creditNoteAmount: number;
  balanceDue: number;
  issuedAt: string;
};

export type CashBookOutflowItem = {
  id: string;
  referenceNo: string;
  txCategory: FinanceTxCategory;
  partyName: string | null;
  description: string;
  externalReference: string | null;
  amount: number;
  txDate: string;
};

export type CashBookReconciliationRow = {
  cash: number;
  card: number;
  bankTransfer: number;
  cheque: number;
  credit: number;
  total: number;
};

export type CashBookBankOutflowItem = CashBookOutflowItem & {
  accountId: string;
  accountName: string | null;
  bankName: string | null;
  accountNumber: string | null;
};

export type DailyCashBookResponse = {
  timezone: string;
  date: string;
  account: {
    id: string;
    name: string;
    isDefault: boolean;
  };
  status: 'OPEN' | 'CLOSED';
  closing: {
    id: string;
    status: 'OPEN' | 'CLOSED';
    openingFloat: number;
    expectedCash: number;
    physicalClosingBalance: number;
    variance: number;
    denominations: Record<string, number>;
    notes: string | null;
    closedBy: string | null;
    closedAt: string | null;
    reopenedBy: string | null;
    reopenedAt: string | null;
    reopenReason: string | null;
  } | null;
  summary: {
    cashInDrawer: number;
    expectedCashInDrawer: number;
    openingFloat: number;
    cashOutflows: number;
    ledgerCredits: number;
    netReceived: number;
  };
  salesSummary: {
    cash: number;
    card: number;
    visa?: number;
    master?: number;
    amex?: number;
    otherCard?: number;
    bankTransfer: number;
    cheque: number;
    credit: number;
    bankCardTotal: number;
    totalSale: number;
  };
  cashBills: CashBookBill[];
  cardBills: CashBookCardOrBankBill[];
  bankBills: CashBookCardOrBankBill[];
  chequeBills: CashBookChequeBill[];
  chequeSummary: {
    received: number;
    clearedAsCash: number;
    clearedToBank: number;
    pendingClearance: number;
  };
  settledPreviousBills: CashBookSettledPreviousBill[];
  settledPreviousTotal: number;
  newCreditBills: CashBookCreditBill[];
  newCreditTotal: number;
  cashOutflows: CashBookOutflowItem[];
  cashOutflowsTotal: number;
  bankOutflows?: CashBookBankOutflowItem[];
  bankOutflowsTotal?: number;
  outgoingCheques?: CashBookChequeBill[];
  outgoingChequeSummary?: {
    issued: number;
    cleared: number;
    pendingClearance: number;
    bounced: number;
  };
  reconciliation: {
    rows: {
      openingBalance: CashBookReconciliationRow;
      salesRevenue: CashBookReconciliationRow;
      oldCreditCollected: CashBookReconciliationRow;
      cashOutflows: CashBookReconciliationRow;
      netTotal: CashBookReconciliationRow;
    };
    expectedCashInTill: number;
    physicalClosingBalance: number | null;
    variance: number | null;
  };
};

export function useDailyCashBook(date: string, accountId?: string, enabled = true) {
  return useQuery({
    queryKey: [...FINANCE_CASH_BOOK_QUERY_KEY, date, accountId ?? 'default'],
    enabled: Boolean(date) && enabled,
    queryFn: () => {
      const qs = new URLSearchParams({ date });
      if (accountId) qs.set('accountId', accountId);
      return api<DailyCashBookResponse>(`/clinic/finance/cash-book?${qs.toString()}`);
    },
  });
}

export async function saveCashBookDraft(input: {
  accountId: string;
  date: string;
  denominations: Record<string, number>;
  notes?: string;
}) {
  return api<{
    id: string;
    accountId: string;
    bookDate: string;
    status: 'OPEN' | 'CLOSED';
    openingFloat: number;
    expectedCash: number;
    physicalClosingBalance: number;
    variance: number;
    denominations: Record<string, number>;
    notes: string | null;
  }>('/clinic/finance/cash-book/draft', {
    method: 'POST',
    json: input,
  });
}

export async function closeCashBook(input: {
  accountId: string;
  date: string;
  denominations: Record<string, number>;
  notes?: string;
}) {
  return api<{
    id: string;
    accountId: string;
    bookDate: string;
    status: 'CLOSED';
    openingFloat: number;
    expectedCash: number;
    physicalClosingBalance: number;
    variance: number;
    denominations: Record<string, number>;
    notes: string | null;
    closedBy: string | null;
    closedAt: string | null;
  }>('/clinic/finance/cash-book/close', {
    method: 'POST',
    json: input,
  });
}

export async function reopenCashBook(input: {
  accountId: string;
  date: string;
  reason?: string;
}) {
  return api<{
    id: string;
    accountId: string;
    bookDate: string;
    status: 'OPEN';
    reopenedBy: string | null;
    reopenedAt: string | null;
    reopenReason: string | null;
  }>('/clinic/finance/cash-book/reopen', {
    method: 'POST',
    json: input,
  });
}
