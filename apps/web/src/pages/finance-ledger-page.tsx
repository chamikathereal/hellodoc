import { useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ArrowLeftRight,
  Download,
  FileSpreadsheet,
  Loader2,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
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
import { ApiError } from '@/lib/api';
import { useClinicAuth } from '@/lib/auth';
import { notify } from '@/lib/notify';
import {
  createAdjustment,
  createTransfer,
  formatLkr,
  formatLkrCompact,
  startOfMonthStr,
  todayStr,
  TX_CATEGORY_LABELS,
  useFinanceAccounts,
  useFinanceLedger,
  useInvalidateAllFinance,
  type FinanceDirection,
  type FinanceTxCategory,
} from '@/features/finance/finance-api';
import { LedgerTable } from '@/features/finance/ledger-table';
import { FinanceSubNav } from '@/features/finance/finance-sub-nav';

type PillId = 'ALL' | 'DEPOSITS' | 'WITHDRAWALS' | 'TRANSFERS' | 'ADJUSTMENTS';

const PILLS: Array<{ id: PillId; label: string }> = [
  { id: 'ALL', label: 'All Transactions' },
  { id: 'DEPOSITS', label: 'Deposits (IN)' },
  { id: 'WITHDRAWALS', label: 'Withdrawals (OUT)' },
  { id: 'TRANSFERS', label: 'Internal Transfers' },
  { id: 'ADJUSTMENTS', label: 'Adjustments' },
];

export function FinanceLedgerPage() {
  const { user } = useClinicAuth();
  const isManager = user?.role === 'clinic_manager';
  const { data: accountsData } = useFinanceAccounts();
  const invalidateAll = useInvalidateAllFinance();
  const accounts = (accountsData?.items ?? []).filter((a) => a.active);

  const [accountId, setAccountId] = useState<string>('ALL');
  const [from, setFrom] = useState(startOfMonthStr());
  const [to, setTo] = useState(todayStr());
  const [search, setSearch] = useState('');
  const [pill, setPill] = useState<PillId>('ALL');

  const queryDirection: FinanceDirection | undefined =
    pill === 'DEPOSITS' ? 'CREDIT' : pill === 'WITHDRAWALS' ? 'DEBIT' : undefined;
  const queryCategory: FinanceTxCategory | undefined =
    pill === 'ADJUSTMENTS' ? 'ADJUSTMENT' : undefined;

  const { data: ledger, isLoading } = useFinanceLedger({
    accountId: accountId !== 'ALL' ? accountId : undefined,
    from,
    to,
    direction: queryDirection,
    category: queryCategory,
    search: search.trim() || undefined,
  });

  const displayedItems = useMemo(() => {
    const items = ledger?.items ?? [];
    if (pill === 'TRANSFERS') {
      return items.filter(
        (i) => i.txCategory === 'TRANSFER_IN' || i.txCategory === 'TRANSFER_OUT',
      );
    }
    return items;
  }, [ledger?.items, pill]);

  // Transfer dialog
  const [trfOpen, setTrfOpen] = useState(false);
  const [trfFrom, setTrfFrom] = useState('');
  const [trfTo, setTrfTo] = useState('');
  const [trfAmount, setTrfAmount] = useState('');
  const [trfRef, setTrfRef] = useState('');
  const [trfNotes, setTrfNotes] = useState('');
  const [trfSaving, setTrfSaving] = useState(false);

  // Adjustment dialog
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjAcc, setAdjAcc] = useState('');
  const [adjDir, setAdjDir] = useState<FinanceDirection>('CREDIT');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjDesc, setAdjDesc] = useState('');
  const [adjRef, setAdjRef] = useState('');
  const [adjSaving, setAdjSaving] = useState(false);

  async function handleTransfer() {
    const amt = Number(trfAmount);
    if (!trfFrom || !trfTo || trfFrom === trfTo) {
      notify.error('Select two different accounts');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      notify.error('Enter an amount greater than 0');
      return;
    }
    setTrfSaving(true);
    try {
      await createTransfer({
        fromAccountId: trfFrom,
        toAccountId: trfTo,
        amount: amt,
        referenceNo: trfRef.trim() || undefined,
        notes: trfNotes.trim() || undefined,
      });
      await invalidateAll();
      notify.success('Internal transfer recorded');
      setTrfOpen(false);
      setTrfAmount('');
      setTrfRef('');
      setTrfNotes('');
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Unable to record transfer');
    } finally {
      setTrfSaving(false);
    }
  }

  async function handleAdjustment() {
    const amt = Number(adjAmount);
    if (!adjAcc) {
      notify.error('Select an account');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      notify.error('Enter an amount greater than 0');
      return;
    }
    if (!adjDesc.trim()) {
      notify.error('Enter a description for the adjustment');
      return;
    }
    setAdjSaving(true);
    try {
      await createAdjustment({
        accountId: adjAcc,
        direction: adjDir,
        amount: amt,
        description: adjDesc.trim(),
        referenceNo: adjRef.trim() || undefined,
      });
      await invalidateAll();
      notify.success('Adjustment recorded');
      setAdjOpen(false);
      setAdjAmount('');
      setAdjDesc('');
      setAdjRef('');
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Unable to record adjustment');
    } finally {
      setAdjSaving(false);
    }
  }

  function exportCsv() {
    const headers = [
      'Date',
      'Reference',
      'Account',
      'Type',
      'Description',
      'Party',
      'Credit (LKR)',
      'Debit (LKR)',
      'Balance (LKR)',
    ];
    const rows = displayedItems.map((r) => [
      r.txDate.slice(0, 19).replace('T', ' '),
      r.referenceNo,
      r.accountName,
      TX_CATEGORY_LABELS[r.txCategory] ?? r.txCategory,
      r.description.replace(/"/g, '""'),
      (r.partyName ?? '').replace(/"/g, '""'),
      r.direction === 'CREDIT' ? r.amount.toFixed(2) : '',
      r.direction === 'DEBIT' ? r.amount.toFixed(2) : '',
      r.balanceAfter.toFixed(2),
    ]);
    const csv = [headers, ...rows].map((row) => row.map((v) => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `money-ledger-${from}-to-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportPdf() {
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text(`Money Ledger (${from} to ${to})`, 14, 14);
    doc.setFontSize(9);
    doc.text(
      `Opening: ${formatLkr(ledger?.openingBalance ?? 0)}   |   Total In: ${formatLkr(ledger?.totalCredit ?? 0)}   |   Total Out: ${formatLkr(ledger?.totalDebit ?? 0)}   |   Closing: ${formatLkr(ledger?.closingBalance ?? 0)}`,
      14,
      21,
    );
    autoTable(doc, {
      startY: 26,
      head: [['Date', 'Ref', 'Account', 'Type', 'Description', 'Party', 'Credit', 'Debit', 'Balance']],
      body: displayedItems.map((r) => [
        r.txDate.slice(0, 10),
        r.referenceNo,
        r.accountName,
        TX_CATEGORY_LABELS[r.txCategory] ?? r.txCategory,
        r.description,
        r.partyName ?? '—',
        r.direction === 'CREDIT' ? r.amount.toFixed(2) : '—',
        r.direction === 'DEBIT' ? r.amount.toFixed(2) : '—',
        r.balanceAfter.toFixed(2),
      ]),
      styles: { fontSize: 7.5 },
    });
    doc.save(`money-ledger-${from}-to-${to}.pdf`);
  }

  return (
    <div className="space-y-6">
      <FinanceSubNav />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Money Ledger</h1>
          <p className="text-sm text-muted-foreground">
            Unified Cash &amp; Bank transaction ledger across all clinic accounts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isManager ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setAdjAcc(accountId !== 'ALL' ? accountId : accounts[0]?.id ?? '');
                  setAdjOpen(true);
                }}
              >
                <SlidersHorizontal className="mr-1.5 size-3.5" />
                Adjustment
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setTrfFrom(accounts[0]?.id ?? '');
                  setTrfTo(accounts[1]?.id ?? accounts[0]?.id ?? '');
                  setTrfOpen(true);
                }}
              >
                <ArrowLeftRight className="mr-1.5 size-3.5" />
                Internal Transfer
              </Button>
            </>
          ) : null}
          <Button type="button" variant="outline" size="sm" onClick={exportCsv}>
            <FileSpreadsheet className="mr-1.5 size-3.5" />
            CSV
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={exportPdf}>
            <Download className="mr-1.5 size-3.5" />
            PDF
          </Button>
        </div>
      </div>

      {/* 4 KPI Cards */}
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
            <CardTitle className="text-xs font-medium text-emerald-600">Total Credit (Money in)</CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-bold text-emerald-600 tabular-nums" title={formatLkr(ledger?.totalCredit ?? 0)}>
            {formatLkrCompact(ledger?.totalCredit ?? 0)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-rose-600">Total Debit (Money out)</CardTitle>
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

      {/* Filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1">
            <Label htmlFor="ml-account" className="text-xs text-muted-foreground">Account</Label>
            <select
              id="ml-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="flex h-9 w-56 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="ALL">All Accounts</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.accountType})
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1">
            <Label htmlFor="ml-date-range" className="text-xs text-muted-foreground">
              Date Range
            </Label>
            <DateRangePicker
              id="ml-date-range"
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
          {PILLS.map((p) => (
            <Button
              key={p.id}
              type="button"
              size="sm"
              variant={pill === p.id ? 'default' : 'outline'}
              className="h-7 rounded-full px-3 text-xs"
              onClick={() => setPill(p.id)}
            >
              {p.label}
            </Button>
          ))}
        </div>
      </div>

      <LedgerTable
        items={displayedItems}
        loading={isLoading}
        openingBalance={ledger?.openingBalance}
        closingBalance={ledger?.closingBalance}
        from={from}
        to={to}
        showAccount
      />

      {/* Internal Transfer Dialog */}
      <Dialog open={trfOpen} onOpenChange={setTrfOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Internal Transfer</DialogTitle>
            <DialogDescription>
              Move funds between Cash Drawers and Bank Accounts. Posts linked DEBIT and CREDIT entries atomically.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid gap-1.5">
              <Label htmlFor="trf-from">From Account</Label>
              <select
                id="trf-from"
                value={trfFrom}
                onChange={(e) => setTrfFrom(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({formatLkrCompact(a.currentBalance)})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="trf-to">To Account</Label>
              <select
                id="trf-to"
                value={trfTo}
                onChange={(e) => setTrfTo(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({formatLkrCompact(a.currentBalance)})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="trf-amt">Amount (LKR)</Label>
              <Input
                id="trf-amt"
                type="number"
                step="0.01"
                min="0.01"
                value={trfAmount}
                onChange={(e) => setTrfAmount(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="trf-ref">Reference No (Optional)</Label>
              <Input
                id="trf-ref"
                placeholder="Deposit slip / ref"
                value={trfRef}
                onChange={(e) => setTrfRef(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="trf-notes">Notes (Optional)</Label>
              <Input
                id="trf-notes"
                placeholder="e.g. Cash banked"
                value={trfNotes}
                onChange={(e) => setTrfNotes(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setTrfOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={trfSaving} onClick={() => void handleTransfer()}>
              {trfSaving ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
              Confirm Transfer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Adjustment Dialog */}
      <Dialog open={adjOpen} onOpenChange={setAdjOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Manual Adjustment</DialogTitle>
            <DialogDescription>
              Record bank charges, interest, petty cash corrections, or opening adjustments.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid gap-1.5">
              <Label htmlFor="adj-acc">Account</Label>
              <select
                id="adj-acc"
                value={adjAcc}
                onChange={(e) => setAdjAcc(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.accountType})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="adj-dir">Direction</Label>
                <select
                  id="adj-dir"
                  value={adjDir}
                  onChange={(e) => setAdjDir(e.target.value as FinanceDirection)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="CREDIT">Credit (Money In)</option>
                  <option value="DEBIT">Debit (Money Out)</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="adj-amt">Amount (LKR)</Label>
                <Input
                  id="adj-amt"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={adjAmount}
                  onChange={(e) => setAdjAmount(e.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="adj-desc">Description</Label>
              <Input
                id="adj-desc"
                placeholder="e.g. Monthly bank service charge"
                value={adjDesc}
                onChange={(e) => setAdjDesc(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="adj-ref">Reference No (Optional)</Label>
              <Input
                id="adj-ref"
                value={adjRef}
                onChange={(e) => setAdjRef(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAdjOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={adjSaving} onClick={() => void handleAdjustment()}>
              {adjSaving ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
              Post Adjustment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
