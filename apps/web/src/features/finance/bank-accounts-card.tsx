import { useState } from 'react';
import { Building2, Loader2, Pencil, Plus, Star, Wallet } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import {
  createFinanceAccount,
  formatLkr,
  updateFinanceAccount,
  useFinanceAccounts,
  useInvalidateFinanceAccounts,
  type FinanceAccount,
  type FinanceAccountType,
} from './finance-api';
import { BankAccountDialog } from './bank-account-dialog';
import { BankLogo } from './bank-select';

type FormState = {
  id: string | null;
  accountType: FinanceAccountType;
  name: string;
  bankName: string;
  branchName: string;
  accountNumber: string;
  odLimit: string;
  openingBalance: string;
  openingBalanceDate: string;
  isDefault: boolean;
};

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

const EMPTY_FORM: FormState = {
  id: null,
  accountType: 'BANK',
  name: '',
  bankName: '',
  branchName: '',
  accountNumber: '',
  odLimit: '0',
  openingBalance: '0',
  openingBalanceDate: todayStr(),
  isDefault: false,
};

export function BankAccountsCard() {
  const { data, isLoading } = useFinanceAccounts({ includeInactive: true });
  const invalidate = useInvalidateFinanceAccounts();

  const [open, setOpen] = useState(false);
  const [bankDialogOpen, setBankDialogOpen] = useState(false);
  const [editingBank, setEditingBank] = useState<FinanceAccount | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const accounts = data?.items ?? [];

  function openCreate(type: FinanceAccountType = 'BANK') {
    if (type === 'BANK') {
      setEditingBank(null);
      setBankDialogOpen(true);
      return;
    }
    setForm({ ...EMPTY_FORM, accountType: type, openingBalanceDate: todayStr() });
    setOpen(true);
  }

  function openEdit(acc: FinanceAccount) {
    if (acc.accountType === 'BANK') {
      setEditingBank(acc);
      setBankDialogOpen(true);
      return;
    }
    setForm({
      id: acc.id,
      accountType: acc.accountType,
      name: acc.name,
      bankName: acc.bankName ?? '',
      branchName: acc.branchName ?? '',
      accountNumber: acc.accountNumber ?? '',
      odLimit: String(acc.odLimit ?? 0),
      openingBalance: String(acc.openingBalance ?? 0),
      openingBalanceDate: acc.openingBalanceDate || todayStr(),
      isDefault: acc.isDefault,
    });
    setOpen(true);
  }

  async function handleSave() {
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
        odLimit: form.accountType === 'BANK' ? Number(form.odLimit || 0) : 0,
        openingBalance: Number(form.openingBalance || 0),
        openingBalanceDate: form.openingBalanceDate || todayStr(),
        isDefault: form.isDefault,
      };
      if (form.id) {
        await updateFinanceAccount(form.id, basePayload);
        notify.success('Account updated');
      } else {
        await createFinanceAccount({
          ...basePayload,
          accountType: form.accountType,
        });
        notify.success('Account added');
      }
      await invalidate();
      setOpen(false);
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Unable to save account');
    } finally {
      setSaving(false);
    }
  }

  async function toggleDefault(acc: FinanceAccount) {
    setBusyId(acc.id);
    try {
      await updateFinanceAccount(acc.id, { isDefault: true, active: true });
      await invalidate();
      notify.success(`${acc.name} set as default ${acc.accountType === 'BANK' ? 'bank' : 'cash'} account`);
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Unable to update default account');
    } finally {
      setBusyId(null);
    }
  }

  async function toggleActive(acc: FinanceAccount) {
    setBusyId(acc.id);
    try {
      await updateFinanceAccount(acc.id, { active: !acc.active });
      await invalidate();
      notify.success(acc.active ? `${acc.name} deactivated` : `${acc.name} reactivated`);
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Unable to update account status');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0 border-b border-white/60 pb-4 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className={GLASS_ICON_CIRCLE}>
              <Building2 className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold">Bank &amp; Cash Accounts</CardTitle>
              <CardDescription className="text-xs">
                Manage clinic bank accounts and cash drawers used for invoice payments, refunds, supplier settlements, doctor payouts, and lab expenses.
              </CardDescription>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-3.5 text-xs font-semibold backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
              onClick={() => openCreate('CASH')}
            >
              <Plus className="mr-1.5 size-3.5" />
              Add Cash Drawer
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
              onClick={() => openCreate('BANK')}
            >
              <Plus className="mr-1.5 size-3.5" />
              Add Bank Account
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center gap-2 px-6 py-8 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin text-primary" />
              Loading accounts…
            </div>
          ) : accounts.length === 0 ? (
            <p className="px-6 py-8 text-center text-sm text-muted-foreground">
              No accounts configured yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-white/50 hover:bg-transparent dark:border-white/10">
                    <TableHead className="pl-6 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Bank / Type
                    </TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Account Name
                    </TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Branch
                    </TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Account Number &amp; Usage
                    </TableHead>
                    <TableHead className="text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Balance
                    </TableHead>
                    <TableHead className="pr-6 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accounts.map((acc) => (
                    <TableRow
                      key={acc.id}
                      className={cn(
                        'border-white/50 transition-colors hover:bg-white/50 dark:border-white/10 dark:hover:bg-white/[0.04]',
                        !acc.active && 'bg-muted/30 opacity-65',
                      )}
                    >
                      <TableCell className="pl-6 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className={cn(GLASS_ICON_CIRCLE, 'size-9 shrink-0 overflow-hidden')}>
                            {acc.accountType === 'BANK' ? (
                              <BankLogo
                                bankName={acc.bankName}
                                className="size-6 rounded-md p-0.5 ring-0"
                                iconClassName="size-4 text-[var(--doctor-accent-text,#2563EB)]"
                              />
                            ) : (
                              <Wallet className="size-4 text-emerald-600 dark:text-emerald-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-foreground">
                              {acc.accountType === 'BANK'
                                ? acc.bankName || 'Bank Account'
                                : 'Cash Drawer'}
                            </p>
                            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                              {acc.accountType}
                              {!acc.active ? ' · Inactive' : ''}
                            </p>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="py-3.5 text-sm font-medium text-foreground">
                        {acc.name}
                      </TableCell>

                      <TableCell className="py-3.5 text-sm text-muted-foreground">
                        {acc.accountType === 'BANK' ? acc.branchName || '—' : '—'}
                      </TableCell>

                      <TableCell className="py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {acc.accountType === 'BANK' ? (
                            <>
                              <span className="text-sm font-semibold tabular-nums text-foreground">
                                {acc.accountNumber || '—'}
                              </span>
                              {acc.isMainIncome ? (
                                <span className="inline-flex items-center rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                                  Main Income
                                </span>
                              ) : null}
                              {acc.isMainExpense ? (
                                <span className="inline-flex items-center rounded-md bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                                  Main Expense
                                </span>
                              ) : null}
                              {!acc.isMainIncome && !acc.isMainExpense ? (
                                <span className="text-[11px] text-muted-foreground">—</span>
                              ) : null}
                            </>
                          ) : (
                            <>
                              <span className="text-xs text-muted-foreground">Physical drawer</span>
                              {acc.isDefault ? (
                                <Badge tone="active" className="gap-1 rounded-full px-2 py-0 text-[10px] font-semibold">
                                  <Star className="size-2.5 fill-current" />
                                  Default
                                </Badge>
                              ) : acc.active ? (
                                <button
                                  type="button"
                                  disabled={busyId === acc.id}
                                  onClick={() => void toggleDefault(acc)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/80 bg-white/75 px-2 py-0 text-[10px] font-semibold text-muted-foreground transition-colors hover:border-[var(--doctor-accent,#2563EB)]/30 hover:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] hover:text-[var(--doctor-accent-text,#2563EB)] disabled:opacity-50 dark:border-white/15 dark:bg-white/[0.06]"
                                >
                                  <Star className="size-2.5" />
                                  Set default
                                </button>
                              ) : null}
                            </>
                          )}
                        </div>
                        {acc.accountType === 'BANK' && acc.odLimit > 0 ? (
                          <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                            OD Limit: {formatLkr(acc.odLimit)}
                          </p>
                        ) : null}
                      </TableCell>

                      <TableCell className="py-3.5 text-right">
                        <p className="text-sm font-semibold tabular-nums text-foreground">
                          {formatLkr(acc.currentBalance)}
                        </p>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          Opening: {formatLkr(acc.openingBalance)}
                        </p>
                      </TableCell>

                      <TableCell className="pr-6 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="size-8 cursor-pointer rounded-full border-white/80 bg-white/70 backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                            onClick={() => openEdit(acc)}
                            title="Edit account"
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Switch
                            checked={acc.active}
                            disabled={busyId === acc.id}
                            onCheckedChange={() => void toggleActive(acc)}
                            aria-label={`Toggle ${acc.name} active`}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90vh] flex-col overflow-hidden rounded-3xl border-white/80 bg-white/90 p-0 shadow-2xl backdrop-blur-2xl sm:max-w-lg dark:border-white/15 dark:bg-slate-900/90">
          <DialogHeader className="border-b border-white/60 px-6 pt-6 pb-4 dark:border-white/10">
            <div className="flex items-center gap-3">
              <div className={GLASS_ICON_CIRCLE}>
                {form.accountType === 'BANK' ? (
                  <Building2 className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                ) : (
                  <Wallet className="size-4 text-emerald-600 dark:text-emerald-400" />
                )}
              </div>
              <div>
                <DialogTitle className="text-base font-semibold">
                  {form.id
                    ? 'Edit Account'
                    : form.accountType === 'BANK'
                      ? 'Add Bank Account'
                      : 'Add Cash Drawer'}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs">
                  Balances update automatically from all linked transactions posted to the Money Ledger.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="flex-1 space-y-3.5 overflow-y-auto px-6 py-5">
            <div className="grid gap-1.5">
              <Label htmlFor="fa-name" className="text-xs font-semibold">Account Name</Label>
              <Input
                id="fa-name"
                placeholder={form.accountType === 'BANK' ? 'e.g. BOC Current Account' : 'e.g. Reception Cash Drawer'}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="h-9 rounded-full border-white/80 bg-white/75 shadow-2xs dark:border-white/15 dark:bg-slate-950/55"
              />
            </div>

            {form.accountType === 'BANK' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="fa-bank" className="text-xs font-semibold">Bank Name</Label>
                  <Input
                    id="fa-bank"
                    placeholder="e.g. Bank of Ceylon"
                    value={form.bankName}
                    onChange={(e) => setForm((f) => ({ ...f, bankName: e.target.value }))}
                    className="h-9 rounded-full border-white/80 bg-white/75 shadow-2xs dark:border-white/15 dark:bg-slate-950/55"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="fa-branch" className="text-xs font-semibold">Branch</Label>
                  <Input
                    id="fa-branch"
                    placeholder="e.g. Colombo Main"
                    value={form.branchName}
                    onChange={(e) => setForm((f) => ({ ...f, branchName: e.target.value }))}
                    className="h-9 rounded-full border-white/80 bg-white/75 shadow-2xs dark:border-white/15 dark:bg-slate-950/55"
                  />
                </div>
                <div className="grid gap-1.5 sm:col-span-2">
                  <Label htmlFor="fa-number" className="text-xs font-semibold">Account Number</Label>
                  <Input
                    id="fa-number"
                    placeholder="e.g. 001234567890"
                    value={form.accountNumber}
                    onChange={(e) => setForm((f) => ({ ...f, accountNumber: e.target.value }))}
                    className="h-9 rounded-full border-white/80 bg-white/75 shadow-2xs dark:border-white/15 dark:bg-slate-950/55"
                  />
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="fa-opening" className="text-xs font-semibold">Opening Balance (LKR)</Label>
                <Input
                  id="fa-opening"
                  type="number"
                  step="0.01"
                  value={form.openingBalance}
                  onChange={(e) => setForm((f) => ({ ...f, openingBalance: e.target.value }))}
                  className="h-9 rounded-full border-white/80 bg-white/75 tabular-nums shadow-2xs dark:border-white/15 dark:bg-slate-950/55"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="fa-opening-date" className="text-xs font-semibold">Opening Balance Date</Label>
                <DateRangePicker
                  id="fa-opening-date"
                  single
                  align="end"
                  placeholder="Select date"
                  value={{ from: form.openingBalanceDate, to: form.openingBalanceDate }}
                  triggerClassName="rounded-full border-white/80 bg-white/75 shadow-2xs dark:border-white/15 dark:bg-slate-950/55"
                  onChange={(next) =>
                    setForm((f) => ({ ...f, openingBalanceDate: next.from }))
                  }
                />
              </div>
            </div>

            {form.accountType === 'BANK' ? (
              <div className="grid gap-1.5">
                <Label htmlFor="fa-od" className="text-xs font-semibold">Overdraft (OD) Limit (LKR)</Label>
                <Input
                  id="fa-od"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.odLimit}
                  onChange={(e) => setForm((f) => ({ ...f, odLimit: e.target.value }))}
                  className="h-9 rounded-full border-white/80 bg-white/75 tabular-nums shadow-2xs dark:border-white/15 dark:bg-slate-950/55"
                />
              </div>
            ) : null}

            <div className="flex items-center justify-between rounded-2xl bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] px-4 py-3">
              <div>
                <p className="text-sm font-medium">Set as default {form.accountType === 'BANK' ? 'bank' : 'cash'} account</p>
                <p className="text-xs text-muted-foreground">
                  Pre-selected automatically in payment and payout forms.
                </p>
              </div>
              <Switch
                checked={form.isDefault}
                onCheckedChange={(checked) => setForm((f) => ({ ...f, isDefault: checked }))}
              />
            </div>
          </div>
          <DialogFooter className="gap-2 border-t border-white/60 bg-white/40 px-6 py-4 dark:border-white/10 dark:bg-white/[0.02]">
            <Button
              type="button"
              variant="outline"
              className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 dark:border-white/15 dark:bg-white/[0.06]"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-5 font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
            >
              {saving ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
              {form.id ? 'Save Changes' : 'Create Account'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BankAccountDialog
        open={bankDialogOpen}
        onOpenChange={setBankDialogOpen}
        account={editingBank}
        onSaved={async () => {
          await invalidate();
        }}
      />
    </>
  );
}
