import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
  LockOpen,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { ApiError } from '@/lib/api';
import { useClinicAuth } from '@/lib/auth';
import { notify } from '@/lib/notify';
import {
  CASH_BOOK_DENOMINATIONS,
  closeCashBook,
  formatLkr,
  reopenCashBook,
  saveCashBookDraft,
  todayStr,
  useDailyCashBook,
  useFinanceAccounts,
  useInvalidateAllFinance,
} from '@/features/finance/finance-api';
import { CashBookBillTables } from '@/features/finance/cash-book-bill-tables';
import { CashBookOutflowTables } from '@/features/finance/cash-book-outflow-tables';
import { CashBookDenominationCounter } from '@/features/finance/cash-book-denomination-counter';
import { CashBookReconciliation } from '@/features/finance/cash-book-reconciliation';
import { CashBookSalesSummary } from '@/features/finance/cash-book-sales-summary';

function emptyDenominations(): Record<string, number> {
  const map: Record<string, number> = {};
  for (const d of CASH_BOOK_DENOMINATIONS) {
    map[String(d)] = 0;
  }
  return map;
}

function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function formatClosedAt(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-LK', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function FinanceCashBookPage() {
  const { user } = useClinicAuth();
  const isManager = user?.role === 'clinic_manager';
  const invalidateAll = useInvalidateAllFinance();

  const { data: accountsData, isLoading: loadingAccounts } = useFinanceAccounts();
  const cashAccounts = useMemo(
    () => (accountsData?.items ?? []).filter((a) => a.active && a.accountType === 'CASH'),
    [accountsData?.items],
  );

  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [denominations, setDenominations] = useState<Record<string, number>>(emptyDenominations);

  const [closeOpen, setCloseOpen] = useState(false);
  const [closeNotes, setCloseNotes] = useState('');
  const [closingSaving, setClosingSaving] = useState(false);
  const [draftOpen, setDraftOpen] = useState(false);
  const [draftSaving, setDraftSaving] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<string>('');

  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [reopeningSaving, setReopeningSaving] = useState(false);

  useEffect(() => {
    if (cashAccounts.length > 0 && !cashAccounts.some((a) => a.id === selectedAccountId)) {
      const def = cashAccounts.find((a) => a.isDefault) ?? cashAccounts[0];
      setSelectedAccountId(def.id);
    }
  }, [cashAccounts, selectedAccountId]);

  const activeAccount = cashAccounts.find((a) => a.id === selectedAccountId);
  const {
    data: cashBook,
    isLoading: loadingBook,
    isFetching,
  } = useDailyCashBook(selectedDate, activeAccount?.id, Boolean(activeAccount?.id));

  // Sync saved denominations whenever date/account changes or closing snapshot updates.
  useEffect(() => {
    const next = cashBook?.closing?.denominations
      ? { ...emptyDenominations(), ...cashBook.closing.denominations }
      : emptyDenominations();
    setDenominations(next);
    setSavedSnapshot(JSON.stringify(next));
  }, [cashBook?.date, cashBook?.account.id, cashBook?.status, cashBook?.closing?.closedAt]);

  const isClosed = cashBook?.status === 'CLOSED';
  const hasUnsavedChanges = useMemo(
    () => !isClosed && JSON.stringify(denominations) !== savedSnapshot,
    [isClosed, denominations, savedSnapshot],
  );
  const livePhysicalBalance = useMemo(
    () =>
      CASH_BOOK_DENOMINATIONS.reduce(
        (sum, d) => sum + d * (Number(denominations[String(d)] ?? 0) || 0),
        0,
      ),
    [denominations],
  );
  const expectedCash = cashBook?.reconciliation.expectedCashInTill ?? 0;
  const liveVariance = Math.round((livePhysicalBalance - expectedCash + Number.EPSILON) * 100) / 100;

  async function handleSaveDraft() {
    if (!activeAccount || !cashBook || isClosed) return;
    setDraftSaving(true);
    try {
      await saveCashBookDraft({
        accountId: activeAccount.id,
        date: selectedDate,
        denominations,
      });
      setSavedSnapshot(JSON.stringify(denominations));
      await invalidateAll();
      notify.success('Cash count draft saved');
      setDraftOpen(false);
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Unable to save draft');
    } finally {
      setDraftSaving(false);
    }
  }

  async function handleCloseDrawer() {
    if (!activeAccount || !cashBook) return;
    setClosingSaving(true);
    try {
      const res = await closeCashBook({
        accountId: activeAccount.id,
        date: selectedDate,
        denominations,
        notes: closeNotes.trim() || undefined,
      });
      await invalidateAll();
      notify.success(
        res.variance === 0
          ? 'Daily Cash Book closed cleanly'
          : `Daily Cash Book closed — variance ${formatLkr(res.variance)}`,
      );
      setCloseOpen(false);
      setCloseNotes('');
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Unable to close cash book');
    } finally {
      setClosingSaving(false);
    }
  }

  async function handleReopenDrawer() {
    if (!activeAccount) return;
    setReopeningSaving(true);
    try {
      await reopenCashBook({
        accountId: activeAccount.id,
        date: selectedDate,
        reason: reopenReason.trim() || undefined,
      });
      await invalidateAll();
      notify.success('Cash Book reopened');
      setReopenOpen(false);
      setReopenReason('');
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Unable to reopen cash book');
    } finally {
      setReopeningSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Daily Cash Book</h1>
          <p className="text-sm text-muted-foreground">
            Open, reconcile, and close the cash drawer for the selected day.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-md border border-border bg-card">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-8 rounded-r-none"
              onClick={() => setSelectedDate((d) => shiftDate(d, -1))}
              title="Previous day"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="h-9 w-[148px] rounded-none border-x border-y-0 bg-transparent text-xs focus-visible:ring-0"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-8 rounded-l-none"
              onClick={() => setSelectedDate((d) => shiftDate(d, 1))}
              title="Next day"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>

          <Button
            type="button"
            variant={selectedDate === todayStr() ? 'default' : 'outline'}
            size="sm"
            onClick={() => setSelectedDate(todayStr())}
          >
            Today
          </Button>

          {cashBook ? (
            <Badge
              variant="outline"
              className={
                isClosed
                  ? 'border-slate-400/60 bg-slate-100 px-2.5 py-1 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  : 'border-emerald-500/40 bg-emerald-50 px-2.5 py-1 text-xs text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300'
              }
            >
              {isClosed ? 'Drawer closed' : 'Drawer open'}
            </Badge>
          ) : null}

          {cashBook && !isClosed ? (
            <Button type="button" size="sm" onClick={() => setCloseOpen(true)}>
              <Lock className="mr-1.5 size-3.5" />
              Close Drawer
            </Button>
          ) : null}
        </div>
      </div>

      {/* Cash Drawer Selector (if multiple drawers) */}
      {cashAccounts.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          {cashAccounts.map((acc) => (
            <Button
              key={acc.id}
              type="button"
              variant={acc.id === selectedAccountId ? 'default' : 'outline'}
              size="sm"
              onClick={() => setSelectedAccountId(acc.id)}
            >
              <Wallet className="mr-1.5 size-3.5" />
              {acc.name}
            </Button>
          ))}
        </div>
      ) : null}

      {loadingAccounts ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading cash drawers…
        </div>
      ) : !activeAccount ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No active cash drawer found. Add one in Billing Settings → Bank &amp; Cash Accounts.
          </CardContent>
        </Card>
      ) : loadingBook ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading daily cash book…
        </div>
      ) : cashBook ? (
        <>
          {/* KPI Summary Card */}
          <Card>
            <CardContent className="space-y-4 py-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <div className="text-xs text-muted-foreground">Cash in Drawer</div>
                  <div className="mt-1 text-xl font-bold tabular-nums">
                    {formatLkr(cashBook.summary.cashInDrawer)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {isClosed
                      ? `Counted · expected ${formatLkr(cashBook.summary.expectedCashInDrawer)}`
                      : 'Expected · not closed yet'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Opening Float</div>
                  <div className="mt-1 text-xl font-bold tabular-nums">
                    {formatLkr(cashBook.summary.openingFloat)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Carried from prior day
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Cash Outflows</div>
                  <div className="mt-1 text-xl font-bold tabular-nums">
                    {formatLkr(cashBook.summary.cashOutflows)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Debits from cash drawer
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Net Received</div>
                  <div className="mt-1 text-xl font-bold tabular-nums">
                    {formatLkr(cashBook.summary.netReceived)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Cash, card, bank &amp; cleared cheques after outflows
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground">
                <div>
                  Drawer: <span className="font-medium text-foreground">{cashBook.account.name}</span>
                  {' · '}
                  {isManager ? 'Manager' : 'Cashier'}:{' '}
                  <span className="font-medium text-foreground">{user?.name || 'Staff'}</span>
                  {isFetching ? <Loader2 className="ml-2 inline size-3 animate-spin" /> : null}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Locked Banner */}
          {isClosed ? (
            <Card className="border-slate-300 bg-muted/50 dark:border-slate-700">
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="flex items-center gap-2">
                  <Lock className="size-4 text-muted-foreground" />
                  <span>
                    Drawer closed on{' '}
                    <strong>{formatClosedAt(cashBook.closing?.closedAt ?? null)}</strong>. This
                    day&apos;s cash book is locked.
                    {cashBook.closing?.notes ? (
                      <span className="ml-2 text-muted-foreground">Note: {cashBook.closing.notes}</span>
                    ) : null}
                  </span>
                </div>
                {isManager ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setReopenOpen(true)}
                  >
                    <LockOpen className="mr-1.5 size-3.5" />
                    Reopen Cash Book
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {/* Daily Sales Summary */}
          <CashBookSalesSummary {...cashBook.salesSummary} />

          {/* Bill Breakdowns */}
          <CashBookBillTables
            cashBills={cashBook.cashBills}
            cardBills={cashBook.cardBills}
            bankBills={cashBook.bankBills}
            chequeBills={cashBook.chequeBills}
            chequeSummary={cashBook.chequeSummary}
          />

          {/* Outgoing Breakdowns (Cash Drawer Debits + Bank & Cleared Cheque Outflows) */}
          <CashBookOutflowTables
            cashOutflows={cashBook.cashOutflows}
            cashOutflowsTotal={cashBook.cashOutflowsTotal}
            bankOutflows={cashBook.bankOutflows ?? []}
            bankOutflowsTotal={cashBook.bankOutflowsTotal ?? 0}
          />

          {/* Denomination Counter */}
          <CashBookDenominationCounter
            denominations={denominations}
            readOnly={isClosed}
            saving={draftSaving}
            hasUnsavedChanges={hasUnsavedChanges}
            onChange={(key, count) =>
              setDenominations((prev) => ({ ...prev, [key]: count }))
            }
            onSaveDraft={() => setDraftOpen(true)}
          />

          {/* Cash Reconciliation Summary */}
          <CashBookReconciliation
            rows={cashBook.reconciliation.rows}
            expectedCashInTill={cashBook.reconciliation.expectedCashInTill}
            livePhysicalBalance={
              isClosed && cashBook.reconciliation.physicalClosingBalance !== null
                ? cashBook.reconciliation.physicalClosingBalance
                : livePhysicalBalance
            }
            isClosed={isClosed}
          />
        </>
      ) : null}

      {/* Save Draft Confirmation Dialog */}
      <Dialog open={draftOpen} onOpenChange={setDraftOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Save Cash Count Draft?</DialogTitle>
            <DialogDescription>
              Save these denomination counts as a draft for {selectedDate} ({activeAccount?.name}).
              The drawer will remain open until you close it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5 rounded-md border bg-muted/40 p-3 text-xs tabular-nums">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Expected cash in till</span>
              <span className="font-medium">{formatLkr(expectedCash)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Draft physical count</span>
              <span className="font-semibold">{formatLkr(livePhysicalBalance)}</span>
            </div>
            <div className="flex justify-between border-t border-border/60 pt-1.5">
              <span className="font-medium">
                {liveVariance > 0 ? 'Excess' : liveVariance < 0 ? 'Shortage' : 'Variance'}
              </span>
              <span
                className={`font-bold ${
                  liveVariance > 0
                    ? 'text-emerald-600'
                    : liveVariance < 0
                      ? 'text-rose-600'
                      : 'text-foreground'
                }`}
              >
                {formatLkr(liveVariance)}
              </span>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDraftOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={draftSaving} onClick={() => void handleSaveDraft()}>
              {draftSaving ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
              Confirm &amp; Save Draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Close Drawer Dialog */}
      <Dialog open={closeOpen} onOpenChange={setCloseOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Close Daily Cash Book</DialogTitle>
            <DialogDescription>
              Confirm and lock the cash drawer count for {selectedDate} ({activeAccount?.name}).
              This will also record a reconciliation entry in Cash Drawer Count History.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-sm">
            <Card className="bg-muted/40">
              <CardHeader className="pb-2 pt-3">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Reconciliation Preview
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 pb-3 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Expected cash in till</span>
                  <span className="font-medium">{formatLkr(expectedCash)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Physical closing balance</span>
                  <span className="font-semibold">{formatLkr(livePhysicalBalance)}</span>
                </div>
                <div className="flex justify-between border-t border-border/60 pt-1.5">
                  <span className="font-medium">
                    {liveVariance > 0 ? 'Excess' : liveVariance < 0 ? 'Shortage' : 'Variance'}
                  </span>
                  <span
                    className={`font-bold ${
                      liveVariance > 0
                        ? 'text-emerald-600'
                        : liveVariance < 0
                          ? 'text-rose-600'
                          : 'text-foreground'
                    }`}
                  >
                    {formatLkr(liveVariance)}
                  </span>
                </div>
              </CardContent>
            </Card>
            <div className="grid gap-1.5">
              <Label htmlFor="cb-close-notes">Notes (Optional)</Label>
              <Input
                id="cb-close-notes"
                placeholder="e.g. Evening close count verified"
                value={closeNotes}
                onChange={(e) => setCloseNotes(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCloseOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={closingSaving} onClick={() => void handleCloseDrawer()}>
              {closingSaving ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
              Confirm &amp; Lock
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reopen Dialog (Manager only) */}
      <Dialog open={reopenOpen} onOpenChange={setReopenOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reopen Daily Cash Book</DialogTitle>
            <DialogDescription>
              Reopen {selectedDate} ({activeAccount?.name}) so the denomination count can be updated
              and closed again.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5 py-2">
            <Label htmlFor="cb-reopen-reason">Reason (Optional)</Label>
            <Input
              id="cb-reopen-reason"
              placeholder="e.g. Recounted 5,000 notes"
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReopenOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={reopeningSaving} onClick={() => void handleReopenDrawer()}>
              {reopeningSaving ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
              Reopen Cash Book
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
