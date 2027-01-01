import { useEffect, useState } from 'react';
import { Check, Loader2, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { BankSelect } from './bank-select';
import {
  createFinanceAccount,
  todayStr,
  updateFinanceAccount,
  type FinanceAccount,
} from './finance-api';

type BankAccountForm = {
  bankName: string;
  accountNumber: string;
  openingBalance: string;
  name: string;
  branchName: string;
  openingBalanceDate: string;
  odLimit: string;
  isDefault: boolean;
  isMainIncome: boolean;
  isMainExpense: boolean;
};

function makeEmptyForm(): BankAccountForm {
  return {
    bankName: '',
    accountNumber: '',
    openingBalance: '0',
    name: '',
    branchName: '',
    openingBalanceDate: todayStr(),
    odLimit: '0',
    isDefault: false,
    isMainIncome: false,
    isMainExpense: false,
  };
}

export function BankAccountDialog({
  open,
  onOpenChange,
  account,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account?: FinanceAccount | null;
  onSaved: (saved: FinanceAccount) => Promise<void> | void;
}) {
  const [form, setForm] = useState<BankAccountForm>(makeEmptyForm);
  const [addingCustomBank, setAddingCustomBank] = useState(false);
  const [customBankName, setCustomBankName] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAddingCustomBank(false);
    setCustomBankName('');
    if (account) {
      setForm({
        bankName: account.bankName ?? '',
        accountNumber: account.accountNumber ?? '',
        openingBalance: String(account.openingBalance ?? 0),
        name: account.name ?? '',
        branchName: account.branchName ?? '',
        openingBalanceDate: account.openingBalanceDate || todayStr(),
        odLimit: String(account.odLimit ?? 0),
        isDefault: account.isDefault,
        isMainIncome: Boolean(account.isMainIncome),
        isMainExpense: Boolean(account.isMainExpense),
      });
    } else {
      setForm(makeEmptyForm());
    }
  }, [open, account]);

  function commitCustomBank() {
    const trimmed = customBankName.trim();
    if (!trimmed) {
      notify.error('Enter a bank name');
      return;
    }
    setForm((f) => ({ ...f, bankName: trimmed }));
    setCustomBankName('');
    setAddingCustomBank(false);
  }

  async function handleSave() {
    const bankName = form.bankName.trim();
    const accountNumber = form.accountNumber.trim();
    if (!bankName) {
      notify.error('Please select a bank');
      return;
    }
    if (!accountNumber) {
      notify.error('Account number is required');
      return;
    }

    const suffix = accountNumber.length > 4 ? accountNumber.slice(-4) : accountNumber;
    const derivedName = form.name.trim() || `${bankName} (${suffix})`;

    setSaving(true);
    try {
      const payload = {
        name: derivedName,
        bankName,
        branchName: form.branchName.trim() || undefined,
        accountNumber,
        openingBalance: Number(form.openingBalance || 0),
        openingBalanceDate: form.openingBalanceDate || todayStr(),
        odLimit: Number(form.odLimit || 0),
        isDefault: form.isDefault,
        isMainIncome: form.isMainIncome,
        isMainExpense: form.isMainExpense,
      };
      const saved = account?.id
        ? await updateFinanceAccount(account.id, payload)
        : await createFinanceAccount({
            ...payload,
            accountType: 'BANK',
          });
      notify.success(account?.id ? 'Bank account updated' : 'Bank account created');
      await onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Unable to save bank account');
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    'h-10 rounded-lg border-input bg-white shadow-2xs dark:border-white/15 dark:bg-slate-950/55';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col overflow-hidden rounded-2xl border-white/80 bg-white/95 p-0 shadow-2xl backdrop-blur-2xl sm:max-w-xl dark:border-white/15 dark:bg-slate-900/95">
        <DialogHeader className="px-6 pt-6 pb-3 text-left">
          <DialogTitle className="text-lg font-semibold tracking-tight">
            {account?.id ? 'Edit Bank Account' : 'Add Bank Account'}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Create a clinic bank account for deposits, card settlements, and cheques.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-2">
          {/* Bank * dropdown + custom bank + button */}
          <div className="grid gap-1.5">
            <Label htmlFor="bad-bank" className="text-sm font-medium">
              Bank <span className="text-destructive">*</span>
            </Label>
            {addingCustomBank ? (
              <div className="flex items-center gap-2">
                <Input
                  id="bad-bank-custom"
                  autoFocus
                  placeholder="Enter bank name"
                  value={customBankName}
                  onChange={(e) => setCustomBankName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitCustomBank();
                    } else if (e.key === 'Escape') {
                      setAddingCustomBank(false);
                      setCustomBankName('');
                    }
                  }}
                  className={cn(inputClass, 'flex-1')}
                />
                <Button
                  type="button"
                  size="icon"
                  className="size-10 shrink-0 rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
                  onClick={commitCustomBank}
                  title="Use bank name"
                >
                  <Check className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-10 shrink-0 rounded-lg"
                  onClick={() => {
                    setAddingCustomBank(false);
                    setCustomBankName('');
                  }}
                  title="Cancel"
                >
                  <X className="size-4" />
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <BankSelect
                    id="bad-bank"
                    value={form.bankName}
                    onValueChange={(next) => setForm((f) => ({ ...f, bankName: next }))}
                    placeholder="Select bank"
                    className={inputClass}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-10 shrink-0 rounded-lg border-input bg-white shadow-2xs hover:bg-muted dark:border-white/15 dark:bg-slate-950/55"
                  onClick={() => setAddingCustomBank(true)}
                  title="Add another bank"
                  aria-label="Add another bank"
                >
                  <Plus className="size-4" />
                </Button>
              </div>
            )}
          </div>

          {/* Account Number * & Initial Balance */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="bad-number" className="text-sm font-medium">
                Account Number <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bad-number"
                placeholder="e.g., 1234567890"
                value={form.accountNumber}
                onChange={(e) => setForm((f) => ({ ...f, accountNumber: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bad-balance" className="text-sm font-medium">
                Initial Balance
              </Label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                  LKR
                </span>
                <Input
                  id="bad-balance"
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={form.openingBalance}
                  onChange={(e) => setForm((f) => ({ ...f, openingBalance: e.target.value }))}
                  className={cn(inputClass, 'pl-11 tabular-nums')}
                />
              </div>
            </div>
          </div>

          {/* Account Name & Branch */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="bad-name" className="text-sm font-medium">
                Account Name
              </Label>
              <Input
                id="bad-name"
                placeholder="e.g., Main Operations"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bad-branch" className="text-sm font-medium">
                Branch
              </Label>
              <Input
                id="bad-branch"
                placeholder="e.g., Colombo Fort"
                value={form.branchName}
                onChange={(e) => setForm((f) => ({ ...f, branchName: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>

          {/* Opening Date & OD Limit */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="bad-date" className="text-sm font-medium">
                Opening Balance Date
              </Label>
              <DateRangePicker
                id="bad-date"
                single
                align="end"
                placeholder="Select date"
                value={{ from: form.openingBalanceDate, to: form.openingBalanceDate }}
                triggerClassName={cn(inputClass, 'w-full')}
                onChange={(next) =>
                  setForm((f) => ({ ...f, openingBalanceDate: next.from }))
                }
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bad-od" className="text-sm font-medium">
                OD Limit
              </Label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                  LKR
                </span>
                <Input
                  id="bad-od"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={form.odLimit}
                  onChange={(e) => setForm((f) => ({ ...f, odLimit: e.target.value }))}
                  className={cn(inputClass, 'pl-11 tabular-nums')}
                />
              </div>
            </div>
          </div>

          {/* IN / OUT toggle cards matching reference */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-4 rounded-xl bg-muted/50 px-4 py-3.5 dark:bg-white/[0.04]">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-foreground">Main Income Account</p>
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                    IN
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Offered when money comes in: invoice &amp; card payments, collections, and cheque deposits. You can mark more than one account.
                </p>
              </div>
              <Switch
                checked={form.isMainIncome}
                onCheckedChange={(checked) => setForm((f) => ({ ...f, isMainIncome: checked }))}
              />
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl bg-muted/50 px-4 py-3.5 dark:bg-white/[0.04]">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-foreground">Main Expense Account</p>
                  <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                    OUT
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Offered when money goes out: supplier payments, doctor payouts, lab expenses, and issued cheques. You can mark more than one account.
                </p>
              </div>
              <Switch
                checked={form.isMainExpense}
                onCheckedChange={(checked) => setForm((f) => ({ ...f, isMainExpense: checked }))}
              />
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 px-6 pt-3 pb-6">
          <Button
            type="button"
            variant="outline"
            className="h-10 cursor-pointer rounded-lg px-5"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="h-10 cursor-pointer rounded-lg bg-[#2563EB] px-5 font-semibold text-white shadow-sm hover:bg-[#1D4ED8]"
          >
            {saving ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
            {account?.id ? 'Save Changes' : 'Create Account'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
