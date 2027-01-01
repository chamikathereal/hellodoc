import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FinanceAccountSelect } from '@/features/finance/finance-account-select';
import { useFinanceAccounts, type ChequeType } from '@/features/finance/finance-api';
import { PaymentConfirmDialog } from '@/features/finance/payment-confirm-dialog';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';
import { SUPPLIER_PAYMENT_METHODS, type SupplierBill, type SupplierPayment } from '../types';

export type PayGrnTarget = {
  id: string;
  grnNumber: string;
  supplierName?: string;
  totalAmount: string;
  paidAmount: string;
  outstandingAmount: string;
};

type PaymentLine = {
  paymentMethod: string;
  amount: string;
  referenceNo: string;
  accountId: string;
  bankName: string;
  payableDate: string;
  chequeType: ChequeType;
};

type RecordSupplierPaymentDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supplierId: string;
  bills: SupplierBill[];
  payments?: SupplierPayment[];
  grnTarget?: PayGrnTarget | null;
  availableCredit?: number;
  onSuccess: () => void;
};

export function RecordSupplierPaymentDialog({
  open,
  onOpenChange,
  supplierId,
  bills,
  payments,
  grnTarget,
  availableCredit = 0,
  onSuccess,
}: RecordSupplierPaymentDialogProps) {
  const queryClient = useQueryClient();
  const { data: accountsData } = useFinanceAccounts();
  const [selectedGrnId, setSelectedGrnId] = useState<string>('NONE');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<PaymentLine[]>([
    {
      paymentMethod: 'CASH',
      amount: '',
      referenceNo: '',
      accountId: '',
      bankName: '',
      payableDate: new Date().toISOString().slice(0, 10),
      chequeType: 'CROSSED',
    },
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const today = new Date().toISOString().slice(0, 10);
    if (grnTarget) {
      setSelectedGrnId(grnTarget.id);
      setLines([
        {
          paymentMethod: 'CASH',
          amount: Number(grnTarget.outstandingAmount).toFixed(2),
          referenceNo: '',
          accountId: '',
          bankName: '',
          payableDate: today,
          chequeType: 'CROSSED',
        },
      ]);
    } else {
      setSelectedGrnId('NONE');
      setLines([
        {
          paymentMethod: 'CASH',
          amount: '',
          referenceNo: '',
          accountId: '',
          bankName: '',
          payableDate: today,
          chequeType: 'CROSSED',
        },
      ]);
    }
    setNotes('');
    setConfirmOpen(false);
  }, [open, grnTarget]);

  const totalSettling = lines.reduce((sum, line) => {
    const val = Number(line.amount);
    return sum + (Number.isFinite(val) && val > 0 ? val : 0);
  }, 0);

  const accountRequestedTotals = new Map<string, number>();
  for (const line of lines) {
    if (line.paymentMethod === 'CREDIT_POOL' || line.paymentMethod === 'CHEQUE') continue;
    if (!line.accountId) continue;
    const val = Number(line.amount);
    if (!Number.isFinite(val) || val <= 0) continue;
    accountRequestedTotals.set(line.accountId, (accountRequestedTotals.get(line.accountId) ?? 0) + val);
  }
  const hasInsufficientBalance = Array.from(accountRequestedTotals.entries()).some(
    ([acctId, needed]) => {
      const acct = accountsData?.items.find((a) => a.id === acctId);
      return acct !== undefined && needed > acct.availableBalance + 0.005;
    },
  );

  const parsePositiveAmount = (raw: string) => {
    const val = Number(raw);
    return Number.isFinite(val) && val > 0 ? val : 0;
  };

  const getSelectedGrnOutstanding = (): number => {
    if (grnTarget) return Number(grnTarget.outstandingAmount) || 0;
    if (selectedGrnId === 'NONE' || !payments) return 0;
    const bill = bills.find((b) => b.id === selectedGrnId);
    if (!bill) return 0;
    const alreadyPaid = payments
      .filter((p) => p.grnId === bill.id && p.status !== 'BOUNCED')
      .reduce((sum, p) => sum + parsePositiveAmount(p.amount), 0);
    return Math.max(0, Math.round((Number(bill.totalAmount) - alreadyPaid) * 100) / 100);
  };

  const targetOutstanding = getSelectedGrnOutstanding();
  const hasFixedTarget = Boolean(grnTarget) || (selectedGrnId !== 'NONE' && Boolean(payments) && targetOutstanding > 0);

  const rebalanceLastLine = (nextLines: PaymentLine[]): PaymentLine[] => {
    if (!hasFixedTarget || targetOutstanding <= 0 || nextLines.length < 2) return nextLines;
    const lastIndex = nextLines.length - 1;
    const otherSum = nextLines.reduce(
      (sum, line, idx) => (idx === lastIndex ? sum : sum + parsePositiveAmount(line.amount)),
      0,
    );
    const remaining = Math.max(0, Math.round((targetOutstanding - otherSum) * 100) / 100);
    return nextLines.map((line, idx) =>
      idx === lastIndex ? { ...line, amount: remaining.toFixed(2) } : line,
    );
  };

  const addLine = () => {
    setLines((prev) => {
      const currentTotal = prev.reduce((sum, line) => sum + parsePositiveAmount(line.amount), 0);
      const remaining =
        hasFixedTarget && targetOutstanding > 0
          ? Math.max(0, Math.round((targetOutstanding - currentTotal) * 100) / 100)
          : 0;
      return [
        ...prev,
        {
          paymentMethod: 'BANK_TRANSFER',
          amount: remaining > 0 ? remaining.toFixed(2) : '',
          referenceNo: '',
          accountId: '',
          bankName: '',
          payableDate: new Date().toISOString().slice(0, 10),
          chequeType: 'CROSSED',
        },
      ];
    });
  };

  const removeLine = (index: number) => {
    setLines((prev) => {
      if (prev.length <= 1) return prev;
      return rebalanceLastLine(prev.filter((_, i) => i !== index));
    });
  };

  const updateLine = (index: number, patch: Partial<PaymentLine>) => {
    setLines((prev) => {
      const next = prev.map((line, i) => (i === index ? { ...line, ...patch } : line));
      // When paying a specific GRN with multiple methods, auto-calculate the last line.
      if (patch.amount !== undefined && hasFixedTarget && index < next.length - 1) {
        return rebalanceLastLine(next);
      }
      return next;
    });
  };

  const validateBeforePay = () => {
    const parsedLines = lines.map((l) => {
      const selectedAcc = l.accountId
        ? accountsData?.items.find((a) => a.id === l.accountId)
        : undefined;
      return {
        paymentMethod: l.paymentMethod,
        amount: Number(l.amount),
        accountId:
          l.paymentMethod === 'CREDIT_POOL' || !l.accountId ? undefined : l.accountId,
        referenceNo: l.referenceNo.trim() || undefined,
        bankName:
          l.paymentMethod === 'CHEQUE'
            ? (selectedAcc?.bankName || selectedAcc?.name || l.bankName.trim() || undefined)
            : undefined,
        payableDate:
          l.paymentMethod === 'CHEQUE' ? l.payableDate || undefined : undefined,
        chequeType:
          l.paymentMethod === 'CHEQUE' ? l.chequeType : undefined,
      };
    });

    if (parsedLines.some((l) => !Number.isFinite(l.amount) || l.amount <= 0)) {
      notify.error('Every payment method amount must be greater than 0');
      return null;
    }

    if (grnTarget && totalSettling > Number(grnTarget.outstandingAmount) + 0.01) {
      notify.error(
        `Total settling (LKR ${totalSettling.toFixed(2)}) exceeds remaining balance (LKR ${Number(grnTarget.outstandingAmount).toFixed(2)})`,
      );
      return null;
    }

    const creditUsed = parsedLines
      .filter((l) => l.paymentMethod === 'CREDIT_POOL')
      .reduce((sum, l) => sum + l.amount, 0);
    if (creditUsed > availableCredit + 0.01) {
      notify.error(
        `Available Credit used (LKR ${creditUsed.toFixed(2)}) exceeds supplier credit (LKR ${availableCredit.toFixed(2)})`,
      );
      return null;
    }

    return parsedLines;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateBeforePay()) return;
    setConfirmOpen(true);
  };

  const handleConfirmPayment = async () => {
    const parsedLines = validateBeforePay();
    if (!parsedLines) {
      setConfirmOpen(false);
      return;
    }

    setIsSubmitting(true);
    try {
      await api(`/clinic/inventory/suppliers/${supplierId}/payments`, {
        method: 'POST',
        toast: false,
        json: {
          grnId: grnTarget ? grnTarget.id : selectedGrnId !== 'NONE' ? selectedGrnId : undefined,
          lines: parsedLines,
          notes: notes.trim() || undefined,
        },
      });
      notify.success(grnTarget ? `Payment recorded for ${grnTarget.grnNumber}` : 'Supplier payment recorded');
      void queryClient.invalidateQueries({ queryKey: ['inventory-supplier-profile', supplierId] });
      void queryClient.invalidateQueries({ queryKey: ['supplier-cashbook-outstanding'] });
      void queryClient.invalidateQueries({ queryKey: ['supplier-cashbook-payments'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-suppliers'] });
      setConfirmOpen(false);
      onSuccess();
      onOpenChange(false);
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Failed to record payment');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl border-white/80 bg-white/90 backdrop-blur-xl sm:w-fit sm:min-w-[560px] sm:max-w-[660px] dark:border-white/15 dark:bg-slate-900/90">
        <DialogHeader>
          <DialogTitle>{grnTarget ? `Pay ${grnTarget.grnNumber}` : 'Record Supplier Payment'}</DialogTitle>
          <DialogDescription>
            {grnTarget
              ? 'Record a payment for this goods received note.'
              : 'Log a payment made to this supplier.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {grnTarget ? (
            <div className="grid grid-cols-2 gap-4 rounded-2xl border border-white/75 bg-white/55 px-4 py-3.5 text-sm backdrop-blur-sm sm:grid-cols-4 dark:border-white/12 dark:bg-white/[0.04]">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-muted-foreground">Supplier</p>
                <p className="truncate font-semibold">{grnTarget.supplierName || '—'}</p>
              </div>
              <div className="whitespace-nowrap">
                <p className="text-[11px] font-medium text-muted-foreground">Invoice total</p>
                <p className="font-semibold tabular-nums">
                  LKR {Number(grnTarget.totalAmount).toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                </p>
              </div>
              <div className="whitespace-nowrap">
                <p className="text-[11px] font-medium text-muted-foreground">Already paid</p>
                <p className="font-semibold text-emerald-600 tabular-nums">
                  LKR {Number(grnTarget.paidAmount).toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                </p>
              </div>
              <div className="whitespace-nowrap">
                <p className="text-[11px] font-medium text-muted-foreground">Remaining</p>
                <p className="font-semibold text-destructive tabular-nums">
                  LKR {Number(grnTarget.outstandingAmount).toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Against GRN (Optional)</Label>
              <Select value={selectedGrnId} onValueChange={setSelectedGrnId}>
                <SelectTrigger className="h-9 rounded-full border-white/80 bg-white/75 px-3.5 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]">
                  <SelectValue placeholder="General / Advance payment" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/95 backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                  <SelectItem value="NONE">General / Advance payment</SelectItem>
                  {bills.map((bill) => (
                    <SelectItem key={bill.id} value={bill.id}>
                      {bill.grnNumber} — LKR {Number(bill.totalAmount).toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Payment Methods
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addLine}
                className="h-8 cursor-pointer rounded-full border-white/80 bg-white/75 px-3 text-xs font-semibold shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Add another method
              </Button>
            </div>

            <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1">
              {lines.map((line, index) => (
                <div
                  key={index}
                  className="grid grid-cols-12 gap-2.5 rounded-2xl border border-white/75 bg-white/55 p-3 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]"
                >
                  <div className="col-span-12 flex flex-col gap-2.5 sm:flex-row sm:items-end">
                    <div className="min-w-0 flex-1 space-y-1">
                      <Label className="text-xs">Method</Label>
                      <Select
                        value={line.paymentMethod}
                        onValueChange={(val) => updateLine(index, { paymentMethod: val })}
                      >
                        <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/80 px-3.5 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl border-white/80 bg-white/95 backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                          {SUPPLIER_PAYMENT_METHODS.map((m) => (
                            <SelectItem key={m.value} value={m.value}>
                              {m.label}
                            </SelectItem>
                          ))}
                          {availableCredit > 0 && (grnTarget || selectedGrnId !== 'NONE') && (
                            <SelectItem value="CREDIT_POOL">
                              Available Credit (LKR{' '}
                              {availableCredit.toLocaleString('en-LK', { minimumFractionDigits: 2 })})
                            </SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <Label className="text-xs">Amount (LKR)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="0.00"
                        value={line.amount}
                        onChange={(e) => updateLine(index, { amount: e.target.value })}
                        className="h-9 w-full rounded-full border-white/80 bg-white/80 px-3.5 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
                      />
                    </div>

                    {lines.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="shrink-0 cursor-pointer self-end rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => removeLine(index)}
                        title="Remove method"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>

                  {line.paymentMethod !== 'CREDIT_POOL' && (
                    <div className="col-span-12 space-y-1">
                      <Label className="text-xs">
                        {line.paymentMethod === 'CASH' ? 'Cash Drawer' : 'Bank Account'}
                      </Label>
                      <FinanceAccountSelect
                        method={line.paymentMethod}
                        accountType={line.paymentMethod === 'CASH' ? 'CASH' : 'BANK'}
                        requiredAmount={
                          line.paymentMethod !== 'CHEQUE'
                            ? accountRequestedTotals.get(line.accountId) ?? (Number(line.amount) || 0)
                            : undefined
                        }
                        value={line.accountId}
                        onChange={(accountId) => updateLine(index, { accountId })}
                        className="h-9 w-full rounded-full border-white/80 bg-white/80 px-3.5 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
                      />
                    </div>
                  )}

                  {line.paymentMethod === 'CHEQUE' && (
                    <>
                      <div className="col-span-12 space-y-1 sm:col-span-6">
                        <Label className="text-xs">Cheque Type</Label>
                        <select
                          value={line.chequeType}
                          onChange={(e) =>
                            updateLine(index, { chequeType: e.target.value as ChequeType })
                          }
                          className="flex h-9 w-full rounded-full border border-white/80 bg-white/80 px-3.5 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
                        >
                          <option value="CROSSED">Crossed (A/C payee)</option>
                          <option value="OPEN">Open (can encash)</option>
                        </select>
                      </div>
                      <div className="col-span-12 space-y-1 sm:col-span-6">
                        <Label className="text-xs">Cheque Date</Label>
                        <Input
                          type="date"
                          value={line.payableDate}
                          onChange={(e) => updateLine(index, { payableDate: e.target.value })}
                          className="h-9 rounded-full border-white/80 bg-white/80 px-3.5 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
                        />
                      </div>
                      {line.payableDate > new Date().toISOString().slice(0, 10) ? (
                        <div className="col-span-12">
                          <p className="text-[11px] font-medium text-[#2563EB] dark:text-sky-400">
                            Post-dated cheque · cannot be cleared before {line.payableDate}.
                          </p>
                        </div>
                      ) : null}
                    </>
                  )}

                  <div className="col-span-12 space-y-1">
                    <Label className="text-xs">Reference No (Cheque / Bank Ref)</Label>
                    <Input
                      placeholder="Optional reference number"
                      value={line.referenceNo}
                      onChange={(e) => updateLine(index, { referenceNo: e.target.value })}
                      className="h-9 rounded-full border-white/80 bg-white/80 px-3.5 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pay-notes" className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Notes (Optional)</Label>
            <Input
              id="pay-notes"
              placeholder="Optional payment note"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="h-9 rounded-full border-white/80 bg-white/75 px-4 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
            />
          </div>

          <DialogFooter className="flex-col gap-3 border-t border-white/60 pt-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
            <div className="text-sm whitespace-nowrap">
              <span className="text-muted-foreground">Total settling: </span>
              <span className="font-semibold tabular-nums">
                LKR {totalSettling.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex shrink-0 justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="h-9 shrink-0 cursor-pointer rounded-full border-white/80 bg-white/75 px-4 text-xs font-semibold whitespace-nowrap shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || totalSettling <= 0 || hasInsufficientBalance}
                className="h-9 shrink-0 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-5 text-xs font-semibold whitespace-nowrap text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
              >
                {isSubmitting
                  ? 'Saving...'
                  : `Pay LKR ${totalSettling.toLocaleString('en-LK', { minimumFractionDigits: 2 })}`}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>

      <PaymentConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Confirm Supplier Payment"
        description="Please review the supplier payment details before confirming."
        amount={totalSettling}
        loading={isSubmitting}
        confirmLabel="Confirm & Pay"
        rows={[
          ...(grnTarget?.supplierName
            ? [{ label: 'Supplier', value: grnTarget.supplierName }]
            : []),
          ...(grnTarget
            ? [{ label: 'GRN', value: grnTarget.grnNumber }]
            : selectedGrnId !== 'NONE'
              ? [
                  {
                    label: 'GRN',
                    value: bills.find((b) => b.id === selectedGrnId)?.grnNumber ?? 'Selected GRN',
                  },
                ]
              : []),
          {
            label: 'Method(s)',
            value: Array.from(new Set(lines.map((l) => l.paymentMethod.replace('_', ' ')))).join(' + '),
          },
          ...(lines.length === 1 && lines[0]?.accountId
            ? [
                {
                  label: 'Account',
                  value:
                    accountsData?.items.find((a) => a.id === lines[0].accountId)?.name ??
                    'Selected Account',
                },
              ]
            : []),
        ]}
        onConfirm={handleConfirmPayment}
      />
    </Dialog>
  );
}
