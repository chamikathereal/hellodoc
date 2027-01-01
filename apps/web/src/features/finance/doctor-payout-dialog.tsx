import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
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
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';
import { FinanceAccountSelect } from './finance-account-select';
import { formatLkr, useFinanceAccounts, useInvalidateFinanceAccounts, type ChequeType } from './finance-api';
import { PaymentConfirmDialog } from './payment-confirm-dialog';

type PayoutSummary = {
  doctorId: string;
  doctorName: string;
  totalEarned: number;
  totalPaid: number;
  outstanding: number;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doctorId: string | null;
  doctorName: string;
  periodFrom: string;
  periodTo: string;
  defaultAmount: string;
  onPaid: (doctorId: string, fullyPaid: boolean) => void;
};

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export function DoctorPayoutDialog({
  open,
  onOpenChange,
  doctorId,
  doctorName,
  periodFrom,
  periodTo,
  defaultAmount,
  onPaid,
}: Props) {
  const invalidateAccounts = useInvalidateFinanceAccounts();
  const { data: accountsData } = useFinanceAccounts();

  const [summary, setSummary] = useState<PayoutSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [amount, setAmount] = useState(defaultAmount);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER' | 'CHEQUE'>('CASH');
  const [accountId, setAccountId] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [bankName, setBankName] = useState('');
  const [payableDate, setPayableDate] = useState(todayStr());
  const [chequeType, setChequeType] = useState<ChequeType>('CROSSED');
  const [paidAt, setPaidAt] = useState(todayStr());
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open || !doctorId) return;
    setAmount(defaultAmount && Number(defaultAmount) > 0 ? defaultAmount : '');
    setPaymentMethod('CASH');
    setReferenceNo('');
    setBankName('');
    setPayableDate(todayStr());
    setChequeType('CROSSED');
    setPaidAt(todayStr());
    setNotes('');
    setConfirmOpen(false);
    setLoading(true);

    const sp = new URLSearchParams();
    if (periodFrom) sp.set('from', periodFrom);
    if (periodTo) sp.set('to', periodTo);
    const qs = sp.toString();

    api<PayoutSummary>(`/clinic/billing/reports/doctors/${doctorId}/payouts${qs ? `?${qs}` : ''}`, {
      toast: false,
    })
      .then((res) => {
        setSummary(res);
        if (res.outstanding > 0) {
          setAmount(res.outstanding.toFixed(2));
        }
      })
      .catch(() => {
        setSummary(null);
      })
      .finally(() => setLoading(false));
  }, [open, doctorId, periodFrom, periodTo, defaultAmount]);

  function handleRequestConfirm() {
    if (!doctorId) return;
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      notify.error('Enter a payout amount greater than zero');
      return;
    }
    setConfirmOpen(true);
  }

  async function handleSubmit() {
    if (!doctorId) return;
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      notify.error('Enter a payout amount greater than zero');
      return;
    }

    setSaving(true);
    try {
      const chosenBank = accountsData?.items.find((a) => a.id === accountId);
      await api(`/clinic/billing/reports/doctors/${doctorId}/mark-paid`, {
        method: 'POST',
        json: {
          from: periodFrom || undefined,
          to: periodTo || undefined,
          amount: num.toFixed(2),
          paymentMethod,
          accountId: accountId || undefined,
          referenceNo: referenceNo.trim() || undefined,
          paidAt: paidAt || undefined,
          notes: notes.trim() || undefined,
          bankName:
            paymentMethod === 'CHEQUE'
              ? (chosenBank?.bankName || chosenBank?.name || bankName.trim() || undefined)
              : undefined,
          payableDate: paymentMethod === 'CHEQUE' ? payableDate || undefined : undefined,
          chequeType: paymentMethod === 'CHEQUE' ? chequeType : undefined,
        },
      });
      await invalidateAccounts();
      const remainingAfter = (summary?.outstanding ?? num) - num;
      notify.success(
        paymentMethod === 'CHEQUE'
          ? 'Doctor payout cheque recorded (IN HAND)'
          : 'Doctor payout recorded',
      );
      setConfirmOpen(false);
      onPaid(doctorId, remainingAfter <= 0.01);
      onOpenChange(false);
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Unable to record payout');
    } finally {
      setSaving(false);
    }
  }

  const selectedAccount = accountsData?.items.find((a) => a.id === accountId);
  const parsedAmount = Number(amount);
  const hasInsufficientBalance =
    paymentMethod !== 'CHEQUE' &&
    selectedAccount !== undefined &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    parsedAmount > selectedAccount.availableBalance + 0.005;

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="size-5 text-primary" />
            Record Doctor Payout
          </DialogTitle>
          <DialogDescription>
            {doctorName} · {periodFrom && periodTo ? `Period ${periodFrom} to ${periodTo}` : 'All-time outstanding balance'}
          </DialogDescription>
        </DialogHeader>

        {/* Earned / Paid / Outstanding summary */}
        <div className="grid grid-cols-3 gap-2 rounded-lg border bg-muted/30 p-3 text-center">
          <div>
            <p className="text-[11px] text-muted-foreground">Total Earned</p>
            <p className="text-sm font-semibold tabular-nums">
              {loading ? '…' : formatLkr(summary?.totalEarned ?? defaultAmount)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground">Total Paid</p>
            <p className="text-sm font-semibold text-emerald-600 tabular-nums">
              {loading ? '…' : formatLkr(summary?.totalPaid ?? 0)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground">Outstanding</p>
            <p className="text-sm font-semibold text-amber-600 tabular-nums">
              {loading ? '…' : formatLkr(summary?.outstanding ?? defaultAmount)}
            </p>
          </div>
        </div>

        {/* Form */}
        <div className="grid gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="dp-amount">Payout Amount (LKR)</Label>
              <Input
                id="dp-amount"
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="dp-method">Payment Method</Label>
              <select
                id="dp-method"
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as 'CASH' | 'BANK_TRANSFER' | 'CHEQUE')
                }
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="CASH">Cash</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CHEQUE">Cheque (Outgoing)</option>
              </select>
            </div>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="dp-account">
              {paymentMethod === 'CASH'
                ? 'Cash Drawer'
                : paymentMethod === 'CHEQUE'
                  ? 'Bank Account (optional until cleared)'
                  : 'Bank Account'}
            </Label>
            <FinanceAccountSelect
              id="dp-account"
              method={paymentMethod}
              accountType={paymentMethod === 'CASH' ? 'CASH' : 'BANK'}
              requiredAmount={paymentMethod !== 'CHEQUE' ? Number(amount) || 0 : undefined}
              value={accountId}
              onChange={setAccountId}
            />
          </div>

          {paymentMethod === 'CHEQUE' ? (
            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="dp-cheque-type">Cheque Type</Label>
                  <select
                    id="dp-cheque-type"
                    value={chequeType}
                    onChange={(e) => setChequeType(e.target.value as ChequeType)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="CROSSED">Crossed (A/C payee)</option>
                    <option value="OPEN">Open (can encash)</option>
                  </select>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="dp-payable-date">Cheque Date</Label>
                  <Input
                    id="dp-payable-date"
                    type="date"
                    value={payableDate}
                    onChange={(e) => setPayableDate(e.target.value)}
                  />
                </div>
              </div>
              {payableDate > todayStr() ? (
                <p className="text-[11px] font-medium text-[#2563EB] dark:text-sky-400">
                  Post-dated cheque · cannot be cleared before {payableDate}.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="dp-ref">
                {paymentMethod === 'CHEQUE' ? 'Cheque Number' : 'Reference No (Optional)'}
              </Label>
              <Input
                id="dp-ref"
                placeholder={paymentMethod === 'CHEQUE' ? 'e.g. CHQ-001234' : 'Slip / transfer ref'}
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="dp-date">Paid Date</Label>
              <Input
                id="dp-date"
                type="date"
                value={paidAt}
                onChange={(e) => setPaidAt(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="dp-notes">Notes (Optional)</Label>
            <Input
              id="dp-notes"
              placeholder="Optional settlement note"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="secondary" disabled={saving} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={saving || hasInsufficientBalance || !Number.isFinite(parsedAmount) || parsedAmount <= 0}
            onClick={handleRequestConfirm}
            className="gap-1.5"
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
            {saving ? 'Saving…' : 'Record Payout'}
          </Button>
        </DialogFooter>
      </DialogContent>

      <PaymentConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Confirm Doctor Payout"
        description="Please review the doctor payout details before confirming."
        amount={Number.isFinite(parsedAmount) ? parsedAmount : 0}
        loading={saving}
        confirmLabel="Confirm & Pay"
        rows={[
          { label: 'Doctor', value: doctorName },
          {
            label: 'Method',
            value:
              paymentMethod === 'CASH'
                ? 'Cash'
                : paymentMethod === 'BANK_TRANSFER'
                  ? 'Bank Transfer'
                  : 'Cheque (Outgoing)',
          },
          ...(selectedAccount ? [{ label: 'Account', value: selectedAccount.name }] : []),
          ...(referenceNo.trim()
            ? [
                {
                  label: paymentMethod === 'CHEQUE' ? 'Cheque No' : 'Reference No',
                  value: referenceNo.trim(),
                },
              ]
            : []),
        ]}
        onConfirm={handleSubmit}
      />
    </Dialog>
  );
}
