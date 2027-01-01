import { useEffect, useState } from 'react';
import { Building2, Loader2, Pencil, Plus } from 'lucide-react';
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
import { Switch } from '@/components/ui/switch';
import { ApiError } from '@/lib/api';
import { useClinicAuth } from '@/lib/auth';
import { notify } from '@/lib/notify';
import { CashFlowChart } from '@/features/finance/cash-flow-chart';
import {
  createFinanceAccount,
  formatLkr,
  formatLkrCompact,
  startOfMonthStr,
  todayStr,
  updateFinanceAccount,
  useFinanceAccounts,
  useFinanceLedger,
  useInvalidateAllFinance,
  type FinanceAccount,
} from '@/features/finance/finance-api';
import { LedgerTable } from '@/features/finance/ledger-table';
import { FinanceSubNav } from '@/features/finance/finance-sub-nav';

type BankForm = {
  id: string | null;
  name: string;
  bankName: string;
  branchName: string;
  accountNumber: string;
  openingBalance: string;
  openingBalanceDate: string;
  odLimit: string;
  isDefault: boolean;
};

const EMPTY_FORM: BankForm = {
  id: null,
  name: '',
  bankName: '',
  branchName: '',
  accountNumber: '',
  openingBalance: '0',
  openingBalanceDate: todayStr(),
  odLimit: '0',
  isDefault: false,
};

export function FinanceBanksPage() {
  const { user } = useClinicAuth();
  const isManager = user?.role === 'clinic_manager';
  const { data: accountsData, isLoading: loadingAccounts } = useFinanceAccounts();
  const invalidateAll = useInvalidateAllFinance();

  const bankAccounts = (accountsData?.items ?? []).filter(
    (a) => a.active && a.accountType === 'BANK',
  );

  const [selectedId, setSelectedId] = useState('');
  const [from, setFrom] = useState(startOfMonthStr());
  const [to, setTo] = useState(todayStr());

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<BankForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (bankAccounts.length > 0 && !bankAccounts.some((a) => a.id === selectedId)) {
      const def = bankAccounts.find((a) => a.isDefault) ?? bankAccounts[0];
      setSelectedId(def.id);
    }
  }, [bankAccounts, selectedId]);

  const activeBank = bankAccounts.find((a) => a.id === selectedId);
  const { data: ledger, isLoading: loadingLedger } = useFinanceLedger(
    { accountId: activeBank?.id, from, to },
    Boolean(activeBank?.id),
  );

  function openAdd() {
    setForm({ ...EMPTY_FORM, openingBalanceDate: todayStr() });
    setModalOpen(true);
  }

  function openEdit(acc: FinanceAccount) {
    setForm({
      id: acc.id,
      name: acc.name,
      bankName: acc.bankName ?? '',
      branchName: acc.branchName ?? '',
      accountNumber: acc.accountNumber ?? '',
      openingBalance: String(acc.openingBalance ?? 0),
      openingBalanceDate: acc.openingBalanceDate || todayStr(),
      odLimit: String(acc.odLimit ?? 0),
      isDefault: acc.isDefault,
    });
    setModalOpen(true);
  }

  async function handleSaveBank() {
    if (!form.name.trim()) {
      notify.error('Account name is required');
      return;
    }
    setSaving(true);
    try {
      const basePayload = {
        name: form.name.trim(),
        bankName: form.bankName.trim() || undefined,
        branchName: form.branchName.trim() || undefined,
        accountNumber: form.accountNumber.trim() || undefined,
        openingBalance: Number(form.openingBalance || 0),
        openingBalanceDate: form.openingBalanceDate || todayStr(),
        odLimit: Number(form.odLimit || 0),
        isDefault: form.isDefault,
      };
      if (form.id) {
        await updateFinanceAccount(form.id, basePayload);
        notify.success('Bank account updated');
      } else {
        const created = await createFinanceAccount({
          ...basePayload,
          accountType: 'BANK',
        });
        setSelectedId(created.id);
        notify.success('Bank account added');
      }
      await invalidateAll();
      setModalOpen(false);
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Unable to save bank account');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <FinanceSubNav />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Banks</h1>
          <p className="text-sm text-muted-foreground">
            Monitor bank balances, overdraft availability, daily cash flow, and pending cheques.
          </p>
        </div>
        {isManager ? (
          <div className="flex gap-2">
            {activeBank ? (
              <Button type="button" variant="outline" size="sm" onClick={() => openEdit(activeBank)}>
                <Pencil className="mr-1.5 size-3.5" />
                Edit Balance / Bank
              </Button>
            ) : null}
            <Button type="button" size="sm" onClick={openAdd}>
              <Plus className="mr-1.5 size-3.5" />
              Add Bank
            </Button>
          </div>
        ) : null}
      </div>

      {loadingAccounts ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading bank accounts…
        </div>
      ) : bankAccounts.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <Building2 className="size-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              No bank accounts added yet. Add your first clinic bank account to track transfers and cheques.
            </p>
            {isManager ? (
              <Button type="button" size="sm" onClick={openAdd}>
                <Plus className="mr-1.5 size-3.5" />
                Add Bank
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Horizontal Bank Account sub-tabs */}
          <div className="flex flex-wrap gap-2">
            {bankAccounts.map((acc) => {
              const active = acc.id === selectedId;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setSelectedId(acc.id)}
                  className={`rounded-lg border px-4 py-2 text-left text-sm transition-colors ${
                    active
                      ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'border-border bg-card hover:bg-muted/60'
                  }`}
                >
                  <div className="flex items-center gap-2 font-medium">
                    <Building2 className="size-3.5" />
                    <span>{acc.name}</span>
                  </div>
                  <div
                    className={`mt-0.5 text-xs tabular-nums ${
                      active ? 'text-primary-foreground/85' : 'text-muted-foreground'
                    }`}
                    title={formatLkr(acc.currentBalance)}
                  >
                    {formatLkrCompact(acc.currentBalance)}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Date range */}
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid gap-1">
              <Label htmlFor="bk-date-range" className="text-xs text-muted-foreground">
                Date Range
              </Label>
              <DateRangePicker
                id="bk-date-range"
                value={{ from, to }}
                align="start"
                className="w-full sm:w-72"
                onChange={(next) => {
                  setFrom(next.from);
                  setTo(next.to);
                }}
              />
            </div>
          </div>

          {/* Hero Dark Card: Net Movement */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="bg-slate-900 text-white lg:col-span-1">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium uppercase tracking-wide text-slate-300">
                  Net Movement
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="text-3xl font-bold tabular-nums" title={formatLkr(ledger?.netMovement ?? 0)}>
                  {formatLkrCompact(ledger?.netMovement ?? 0)}
                </div>
                <div className="grid grid-cols-2 gap-3 border-t border-slate-700 pt-3 text-xs">
                  <div>
                    <p className="text-slate-400">Credits in</p>
                    <p className="mt-0.5 font-semibold text-emerald-400 tabular-nums" title={formatLkr(ledger?.totalCredit ?? 0)}>
                      {formatLkrCompact(ledger?.totalCredit ?? 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Debits out</p>
                    <p className="mt-0.5 font-semibold text-rose-400 tabular-nums" title={formatLkr(ledger?.totalDebit ?? 0)}>
                      {formatLkrCompact(ledger?.totalDebit ?? 0)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Cash Flow</CardTitle>
              </CardHeader>
              <CardContent>
                <CashFlowChart series={ledger?.cashFlowSeries ?? []} />
              </CardContent>
            </Card>
          </div>

          {/* 5 KPI Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-[11px] font-medium text-muted-foreground">
                  Opening Balance
                </CardTitle>
              </CardHeader>
              <CardContent className="text-base font-bold tabular-nums" title={formatLkr(ledger?.openingBalance ?? 0)}>
                {formatLkrCompact(ledger?.openingBalance ?? 0)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-[11px] font-medium text-muted-foreground">
                  Closing Balance
                </CardTitle>
              </CardHeader>
              <CardContent className="text-base font-bold tabular-nums" title={formatLkr(ledger?.closingBalance ?? 0)}>
                {formatLkrCompact(ledger?.closingBalance ?? 0)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-[11px] font-medium text-muted-foreground">
                  Available (Bank + OD)
                </CardTitle>
              </CardHeader>
              <CardContent className="text-base font-bold text-primary tabular-nums" title={formatLkr(activeBank?.availableBalance ?? 0)}>
                {formatLkrCompact(activeBank?.availableBalance ?? 0)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-[11px] font-medium text-muted-foreground">
                  OD Limit (Available)
                </CardTitle>
              </CardHeader>
              <CardContent className="text-base font-bold tabular-nums" title={formatLkr(activeBank?.odLimit ?? 0)}>
                {formatLkrCompact(activeBank?.odLimit ?? 0)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-[11px] font-medium text-amber-600">
                  Pending Incoming Cheques
                </CardTitle>
              </CardHeader>
              <CardContent className="text-base font-bold text-amber-600 tabular-nums" title={formatLkr(activeBank?.pendingIncomingCheques ?? 0)}>
                {formatLkrCompact(activeBank?.pendingIncomingCheques ?? 0)}
              </CardContent>
            </Card>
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
      )}

      {/* Add/Edit Bank Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{form.id ? 'Edit Bank Account' : 'Add Bank Account'}</DialogTitle>
            <DialogDescription>
              Bank balances update automatically from posted receipts, transfers, payouts, and cleared cheques.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid gap-1.5">
              <Label htmlFor="bk-name">Display Name</Label>
              <Input
                id="bk-name"
                placeholder="e.g. BOC Current Account"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="bk-bank">Bank Name</Label>
                <Input
                  id="bk-bank"
                  value={form.bankName}
                  onChange={(e) => setForm((f) => ({ ...f, bankName: e.target.value }))}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="bk-branch">Branch</Label>
                <Input
                  id="bk-branch"
                  value={form.branchName}
                  onChange={(e) => setForm((f) => ({ ...f, branchName: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bk-no">Account Number</Label>
              <Input
                id="bk-no"
                value={form.accountNumber}
                onChange={(e) => setForm((f) => ({ ...f, accountNumber: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="bk-open">Opening Balance (LKR)</Label>
                <Input
                  id="bk-open"
                  type="number"
                  step="0.01"
                  value={form.openingBalance}
                  onChange={(e) => setForm((f) => ({ ...f, openingBalance: e.target.value }))}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="bk-open-date">Opening Date</Label>
                <Input
                  id="bk-open-date"
                  type="date"
                  value={form.openingBalanceDate}
                  onChange={(e) => setForm((f) => ({ ...f, openingBalanceDate: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bk-od">OD Limit (LKR)</Label>
              <Input
                id="bk-od"
                type="number"
                step="0.01"
                min="0"
                value={form.odLimit}
                onChange={(e) => setForm((f) => ({ ...f, odLimit: e.target.value }))}
              />
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <div>
                <p className="text-sm font-medium">Set as default bank account</p>
                <p className="text-xs text-muted-foreground">Pre-selected in payment forms.</p>
              </div>
              <Switch
                checked={form.isDefault}
                onCheckedChange={(checked) => setForm((f) => ({ ...f, isDefault: checked }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={saving} onClick={() => void handleSaveBank()}>
              {saving ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
