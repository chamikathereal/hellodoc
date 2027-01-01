import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, History, Loader2, Search, Wallet } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ApiError } from '@/lib/api';
import { useClinicAuth } from '@/lib/auth';
import { notify } from '@/lib/notify';
import {
  createReconciliation,
  formatAmount,
  formatLkr,
  formatLkrCompact,
  startOfMonthStr,
  todayStr,
  useFinanceAccounts,
  useFinanceLedger,
  useInvalidateAllFinance,
  useLatestReconciliation,
  useReconciliationHistory,
  type FinanceTxCategory,
} from '@/features/finance/finance-api';
import { LedgerTable } from '@/features/finance/ledger-table';
import { FinanceSubNav } from '@/features/finance/finance-sub-nav';

const CATEGORY_PILLS: Array<{ label: string; value?: FinanceTxCategory }> = [
  { label: 'All' },
  { label: 'Receipts', value: 'RECEIPT' },
  { label: 'Supplier Payments', value: 'SUPPLIER_PAYMENT' },
  { label: 'Doctor Payouts', value: 'DOCTOR_PAYOUT' },
  { label: 'Lab Expenses', value: 'LAB_EXPENSE' },
  { label: 'Transfers In', value: 'TRANSFER_IN' },
  { label: 'Transfers Out', value: 'TRANSFER_OUT' },
  { label: 'Adjustments', value: 'ADJUSTMENT' },
];

export function FinanceCashDrawerPage() {
  const { user } = useClinicAuth();
  const isManager = user?.role === 'clinic_manager';
  const { data: accountsData, isLoading: loadingAccounts } = useFinanceAccounts();
  const invalidateAll = useInvalidateAllFinance();

  const cashAccounts = (accountsData?.items ?? []).filter(
    (a) => a.active && a.accountType === 'CASH',
  );
  const [selectedId, setSelectedId] = useState('');
  const [from, setFrom] = useState(startOfMonthStr());
  const [to, setTo] = useState(todayStr());
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<FinanceTxCategory | undefined>(undefined);

  const [reconOpen, setReconOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'transactions' | 'history'>('transactions');
  const [historySearch, setHistorySearch] = useState('');
  const [countedAmount, setCountedAmount] = useState('');
  const [reconNotes, setReconNotes] = useState('');
  const [savingRecon, setSavingRecon] = useState(false);

  const formatCountTime = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-LK', {
      timeZone: 'Asia/Colombo',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  useEffect(() => {
    if (cashAccounts.length > 0 && !cashAccounts.some((a) => a.id === selectedId)) {
      const def = cashAccounts.find((a) => a.isDefault) ?? cashAccounts[0];
      setSelectedId(def.id);
    }
  }, [cashAccounts, selectedId]);

  const activeAccount = cashAccounts.find((a) => a.id === selectedId);
  const { data: reconData } = useLatestReconciliation(activeAccount?.id);
  const { data: historyData, isLoading: loadingHistory } = useReconciliationHistory(
    activeAccount?.id,
    activeTab === 'history',
  );

  const filteredHistory = (historyData?.items ?? []).filter((item) => {
    const localDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(
      new Date(item.countedAt),
    );
    if (from && localDate < from) return false;
    if (to && localDate > to) return false;
    const q = historySearch.trim().toLowerCase();
    if (q && !(item.notes ?? '').toLowerCase().includes(q)) return false;
    return true;
  });
  const { data: ledger, isLoading: loadingLedger } = useFinanceLedger(
    {
      accountId: activeAccount?.id,
      from,
      to,
      category,
      search: search.trim() || undefined,
    },
    Boolean(activeAccount?.id),
  );

  async function handleSaveRecon() {
    if (!activeAccount) return;
    const val = Number(countedAmount);
    if (!Number.isFinite(val) || val < 0) {
      notify.error('Enter a valid non-negative counted amount');
      return;
    }
    setSavingRecon(true);
    try {
      const res = await createReconciliation({
        accountId: activeAccount.id,
        countedAmount: val,
        notes: reconNotes.trim() || undefined,
      });
      await invalidateAll();
      notify.success(
        res.reconciliationRequired
          ? `Cash count saved — variance ${formatLkr(res.variance)}`
          : 'Cash drawer reconciled cleanly',
      );
      setReconOpen(false);
      setCountedAmount('');
      setReconNotes('');
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Unable to save cash count');
    } finally {
      setSavingRecon(false);
    }
  }

  return (
    <div className="space-y-6">
      <FinanceSubNav />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Cash Drawer</h1>
          <p className="text-sm text-muted-foreground">
            Track physical cash receipts, payouts, transfers, and drawer reconciliation.
          </p>
        </div>

        {cashAccounts.length > 1 ? (
          <div className="flex flex-wrap gap-2">
            {cashAccounts.map((acc) => (
              <Button
                key={acc.id}
                type="button"
                variant={acc.id === selectedId ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSelectedId(acc.id)}
              >
                <Wallet className="mr-1.5 size-3.5" />
                {acc.name}
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      {loadingAccounts ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading cash drawer…
        </div>
      ) : !activeAccount ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No active cash drawer found. Add one in Billing Settings → Bank &amp; Cash Accounts.
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Reconciliation Banner */}
          <Card
            className={
              reconData?.reconciliationRequired
                ? 'border-amber-500/50 bg-amber-50/60 dark:bg-amber-950/20'
                : 'border-border'
            }
          >
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div className="flex items-center gap-3">
                {reconData?.reconciliationRequired ? (
                  <AlertTriangle className="size-5 shrink-0 text-amber-600" />
                ) : (
                  <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
                )}
                <div className="text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">Physical Cash Drawer · {activeAccount.name}</span>
                    {reconData?.reconciliationRequired ? (
                      <Badge className="bg-amber-600 text-[10px] hover:bg-amber-600">
                        Reconciliation Required
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Last Counted:{' '}
                    <span
                      className="font-medium text-foreground tabular-nums"
                      title={reconData?.latest ? formatLkr(reconData.latest.countedAmount) : undefined}
                    >
                      {reconData?.latest ? formatLkrCompact(reconData.latest.countedAmount) : 'Not counted yet'}
                    </span>
                    {' · '}ERP Book:{' '}
                    <span
                      className="font-medium text-foreground tabular-nums"
                      title={formatLkr(reconData?.currentBookBalance ?? activeAccount.currentBalance)}
                    >
                      {formatLkrCompact(reconData?.currentBookBalance ?? activeAccount.currentBalance)}
                    </span>
                    {reconData?.latest ? (
                      <>
                        {' · '}Variance:{' '}
                        <span
                          className={`font-medium tabular-nums ${reconData.latest.variance !== 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-600'
                            }`}
                          title={formatLkr(reconData.latest.variance)}
                        >
                          {formatLkrCompact(reconData.latest.variance)}
                        </span>
                        {' · '}
                        <span>{formatCountTime(reconData.latest.countedAt)}</span>
                      </>
                    ) : null}
                  </p>
                  {reconData?.latest?.notes ? (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Note: <span className="text-foreground/90">{reconData.latest.notes}</span>
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={activeTab === 'history' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setActiveTab('history')}
                >
                  <History className="mr-1.5 size-3.5" />
                  Count History
                </Button>
                {isManager ? (
                  <Button
                    type="button"
                    variant={reconData?.reconciliationRequired ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => {
                      setCountedAmount(String(activeAccount.currentBalance));
                      setReconOpen(true);
                    }}
                  >
                    {reconData?.reconciliationRequired ? 'Reconcile Now' : 'Record Cash Count'}
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>

          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-xs font-medium text-muted-foreground">Opening Balance</CardTitle>
              </CardHeader>
              <CardContent className="text-xl font-bold tabular-nums" title={formatLkr(ledger?.openingBalance ?? 0)}>
                {formatLkrCompact(ledger?.openingBalance ?? 0)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-xs font-medium text-emerald-600">Total Credit (IN)</CardTitle>
              </CardHeader>
              <CardContent className="text-xl font-bold text-emerald-600 tabular-nums" title={formatLkr(ledger?.totalCredit ?? 0)}>
                {formatLkrCompact(ledger?.totalCredit ?? 0)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-xs font-medium text-rose-600">Total Debit (OUT)</CardTitle>
              </CardHeader>
              <CardContent className="text-xl font-bold text-rose-600 tabular-nums" title={formatLkr(ledger?.totalDebit ?? 0)}>
                {formatLkrCompact(ledger?.totalDebit ?? 0)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-xs font-medium text-muted-foreground">Closing Balance</CardTitle>
              </CardHeader>
              <CardContent className="text-xl font-bold tabular-nums" title={formatLkr(ledger?.closingBalance ?? 0)}>
                {formatLkrCompact(ledger?.closingBalance ?? 0)}
              </CardContent>
            </Card>
          </div>

          {/* View Tabs: Transactions | Count History */}
          <div className="flex flex-wrap items-center gap-2 border-b border-border/70 pb-3">
            <Button
              type="button"
              size="sm"
              variant={activeTab === 'transactions' ? 'default' : 'outline'}
              className="h-8 rounded-full px-4 text-xs"
              onClick={() => setActiveTab('transactions')}
            >
              Transactions
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeTab === 'history' ? 'default' : 'outline'}
              className="h-8 rounded-full px-4 text-xs"
              onClick={() => setActiveTab('history')}
            >
              <History className="mr-1.5 size-3.5" />
              Count History
            </Button>
          </div>

          {activeTab === 'transactions' ? (
            <>
              {/* Filters */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="grid gap-1">
                    <Label htmlFor="cd-date-range" className="text-xs text-muted-foreground">
                      Date Range
                    </Label>
                    <DateRangePicker
                      id="cd-date-range"
                      value={{ from, to }}
                      align="start"
                      className="w-full sm:w-72"
                      onChange={(next) => {
                        setFrom(next.from);
                        setTo(next.to);
                      }}
                    />
                  </div>
                  <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                    <Input
                      placeholder="Search reference, party, description…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="h-9 pl-8"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_PILLS.map((pill) => (
                    <Button
                      key={pill.label}
                      type="button"
                      size="sm"
                      variant={category === pill.value ? 'default' : 'outline'}
                      className="h-7 rounded-full px-3 text-xs"
                      onClick={() => setCategory(pill.value)}
                    >
                      {pill.label}
                    </Button>
                  ))}
                </div>
              </div>

              <LedgerTable
                items={ledger?.items ?? []}
                loading={loadingLedger}
                openingBalance={ledger?.openingBalance}
                closingBalance={ledger?.closingBalance}
                from={from}
                to={to}
              />
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                <div className="grid gap-1">
                  <Label htmlFor="cd-hist-date-range" className="text-xs text-muted-foreground">
                    Date Range
                  </Label>
                  <DateRangePicker
                    id="cd-hist-date-range"
                    value={{ from, to }}
                    align="start"
                    className="w-full sm:w-72"
                    onChange={(next) => {
                      setFrom(next.from);
                      setTo(next.to);
                    }}
                  />
                </div>
                <div className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                  <Input
                    placeholder="Search notes…"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    className="h-9 pl-8"
                  />
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40">
                      <TableHead className="whitespace-nowrap text-[11px]">DATE &amp; TIME</TableHead>
                      <TableHead className="whitespace-nowrap text-right text-[11px]">ERP BOOK (LKR)</TableHead>
                      <TableHead className="whitespace-nowrap text-right text-[11px]">COUNTED (LKR)</TableHead>
                      <TableHead className="whitespace-nowrap text-right text-[11px]">VARIANCE (LKR)</TableHead>
                      <TableHead className="whitespace-nowrap text-[11px]">STATUS</TableHead>
                      <TableHead className="text-[11px]">NOTES</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingHistory ? (
                      <TableRow>
                        <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                          <Loader2 className="mr-2 inline size-4 animate-spin" />
                          Loading count history…
                        </TableCell>
                      </TableRow>
                    ) : filteredHistory.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                          No cash counts found for the selected filters.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredHistory.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {formatCountTime(item.countedAt)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right text-xs tabular-nums">
                            {formatAmount(item.bookBalance)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right text-xs font-medium tabular-nums">
                            {formatAmount(item.countedAmount)}
                          </TableCell>
                          <TableCell
                            className={`whitespace-nowrap text-right text-xs font-semibold tabular-nums ${item.variance !== 0
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                          >
                            {formatAmount(item.variance)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {item.variance === 0 ? (
                              <Badge variant="outline" className="border-emerald-500/40 text-[10px] text-emerald-700 dark:text-emerald-400">
                                Matched
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="border-amber-500/40 text-[10px] text-amber-700 dark:text-amber-400">
                                Variance
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {item.notes || '—'}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Reconciliation Dialog */}
      <Dialog open={reconOpen} onOpenChange={setReconOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Physical Cash Count</DialogTitle>
            <DialogDescription>
              Compare the physical cash in {activeAccount?.name} against the ERP book balance ({formatLkr(activeAccount?.currentBalance ?? 0)}).
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid gap-1.5">
              <Label htmlFor="recon-amt">Counted Amount (LKR)</Label>
              <Input
                id="recon-amt"
                type="number"
                step="0.01"
                min="0"
                value={countedAmount}
                onChange={(e) => setCountedAmount(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="recon-notes">Notes (Optional)</Label>
              <Input
                id="recon-notes"
                placeholder="e.g. Evening drawer close count"
                value={reconNotes}
                onChange={(e) => setReconNotes(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReconOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={savingRecon} onClick={() => void handleSaveRecon()}>
              {savingRecon ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
              Save Count
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
