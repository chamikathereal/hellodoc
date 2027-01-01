import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Calendar, CreditCard, FileText, HeartPulse, Receipt, User } from 'lucide-react';
import { PrintDocumentButton } from '@/components/print-document-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD, LIQUID_GLASS_SUBCARD } from '@/features/dashboard/glass';
import { FinanceAccountSelect } from '@/features/finance/finance-account-select';
import { PaymentConfirmDialog } from '@/features/finance/payment-confirm-dialog';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

type Invoice = {
  id: string;
  invoiceNumber: string | null;
  status: string;
  patientName: string;
  patientNumber: string;
  invoiceTotal: string;
  paid: string;
  balance: string;
  settlement: string;
  excessToReconcile: string;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  patientId: string;
  appointmentId: string | null;
  issuedAt?: string | null;
  version: number;
  items: Array<{
    serviceId: string | null;
    description: string;
    quantity: number;
    unitPrice: string;
    discount: string;
    lineTotal: string;
  }>;
  payments: Array<{
    id: string;
    receipt_number: string;
    amount: string;
    method: string;
    recorded_at?: string;
  }>;
  clinic?: {
    displayName?: string;
    address?: string;
    contact?: string;
    receiptFooter?: string;
  };
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Cash',
  CARD_EXTERNAL: 'Card',
  BANK_TRANSFER: 'Bank Transfer',
};

function formatMethodList(payments: Invoice['payments']): string {
  const unique = Array.from(new Set(payments.map((p) => PAYMENT_METHOD_LABELS[p.method] ?? p.method)));
  return unique.join(' + ') || '—';
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Colombo',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

function settlementTone(status: string, settlement: string) {
  const val = status === 'ISSUED' ? settlement : status;
  if (val === 'PAID') return 'active' as const;
  if (val === 'PARTIALLY_PAID' || val === 'UNPAID' || val === 'ISSUED') return 'pending' as const;
  if (val === 'VOIDED') return 'suspended' as const;
  return 'default' as const;
}

export function InvoiceDetailPage() {
  const { id = '' } = useParams();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const [cardType, setCardType] = useState<'VISA' | 'MASTER' | 'AMEX'>('VISA');
  const [accountId, setAccountId] = useState('');
  const [confirmPayOpen, setConfirmPayOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const payKey = useRef(crypto.randomUUID());
  // Draft line prices (e.g. medicines added automatically from a signed prescription at 0.00).
  const [draftPrices, setDraftPrices] = useState<string[]>([]);
  const [savingDraft, setSavingDraft] = useState(false);

  function showInvoice(data: Invoice) {
    setInvoice(data);
    setDraftPrices(data.items.map((item) => item.unitPrice));
  }

  async function load() {
    const data = await api<Invoice>(`/clinic/invoices/${id}`);
    showInvoice(data);
    setAmount(data.balance);
  }

  async function saveDraftPrices(current: Invoice) {
    const invalid = draftPrices.findIndex((price) => !/^\d+(\.\d{1,2})?$/.test(price.trim()));
    if (invalid >= 0) {
      setError(`Line ${invalid + 1}: enter a price such as 250 or 250.00`);
      return;
    }
    setSavingDraft(true);
    setError(null);
    try {
      const saved = await api<Invoice>(`/clinic/invoices/${id}/draft`, {
        method: 'PATCH',
        json: {
          patientId: current.patientId,
          appointmentId: current.appointmentId ?? undefined,
          version: current.version,
          items: current.items.map((item, index) => ({
            serviceId: item.serviceId,
            description: item.description,
            quantity: item.quantity,
            unitPrice: draftPrices[index]!.trim(),
            discount: item.discount,
          })),
        },
      });
      showInvoice(saved);
      setMessage('Draft prices saved');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save prices');
    } finally {
      setSavingDraft(false);
    }
  }

  useEffect(() => {
    void load().catch((err: unknown) => {
      setError(err instanceof ApiError ? err.message : 'Invoice not found');
    });
  }, [id]);

  if (!invoice) return <p className="text-sm text-muted-foreground">{error ?? 'Loading invoice…'}</p>;

  const editableDraft = invoice.status === 'DRAFT' && invoice.items.every((item) => item.serviceId);
  const pricesChanged = invoice.items.some((item, index) => item.unitPrice !== draftPrices[index]?.trim());
  const showDiscount = Number(invoice.discountTotal) > 0;
  const showTax = Number(invoice.taxTotal) > 0;
  const needsPayment = invoice.status === 'ISSUED' && invoice.balance !== '0.00';
  const receiptNumbers = invoice.payments.map((p) => p.receipt_number).filter(Boolean).join(', ');
  const displayDate = formatDateTime(invoice.issuedAt ?? invoice.payments[0]?.recorded_at);
  const settlementLabel =
    invoice.status === 'DRAFT'
      ? 'Draft'
      : invoice.settlement === 'PARTIALLY_PAID'
        ? 'Partially Paid'
        : invoice.settlement === 'PAID'
          ? 'Paid'
          : invoice.settlement === 'UNPAID'
            ? 'Unpaid'
            : invoice.status;

  return (
    <div className="space-y-4">
      <div className={needsPayment ? 'grid gap-6 lg:grid-cols-[2fr_1fr]' : 'mx-auto max-w-3xl'}>
        <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
          {/* Clinic Header */}
          <CardHeader className="border-b border-white/60 bg-white/30 pb-4 dark:border-white/10 dark:bg-white/[0.02]">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  GLASS_ICON_CIRCLE,
                  'size-10 border-emerald-200/80 bg-emerald-500/15 text-emerald-600 dark:border-emerald-400/25 dark:bg-emerald-500/20 dark:text-emerald-400',
                )}
              >
                <HeartPulse className="size-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-foreground">
                  {invoice.clinic?.displayName || 'Clinic Receipt'}
                </h1>
                <p className="text-xs text-muted-foreground">Clinic Invoice / Payment Receipt</p>
              </div>
            </div>

            {/* Metadata Row */}
            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-white/50 pt-3 text-xs sm:grid-cols-3 dark:border-white/10">
              <div className="flex items-center gap-2">
                <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                <div>
                  <p className="text-[11px] text-muted-foreground">Invoice No.</p>
                  <p className="font-semibold text-foreground tabular-nums">
                    {invoice.invoiceNumber ?? 'Draft'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="size-3.5 shrink-0 text-muted-foreground" />
                <div>
                  <p className="text-[11px] text-muted-foreground">Date</p>
                  <p className="font-medium text-foreground">{displayDate}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Receipt className="size-3.5 shrink-0 text-muted-foreground" />
                <div>
                  <p className="text-[11px] text-muted-foreground">Receipt No.</p>
                  <p className="font-semibold text-foreground tabular-nums">{receiptNumbers || '—'}</p>
                </div>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-5 pt-5 text-sm">
            {/* Patient & Invoice Details */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className={cn(LIQUID_GLASS_SUBCARD, 'space-y-1.5 p-3.5 text-xs')}>
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <User className="size-3.5 text-[var(--doctor-accent-text,#2563EB)]" />
                  Patient Details
                </p>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Patient Name</span>
                  <span className="text-right font-medium text-foreground">{invoice.patientName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Patient ID</span>
                  <span className="text-foreground tabular-nums">{invoice.patientNumber}</span>
                </div>
              </div>

              <div className={cn(LIQUID_GLASS_SUBCARD, 'space-y-1.5 p-3.5 text-xs')}>
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <FileText className="size-3.5 text-[var(--doctor-accent-text,#2563EB)]" />
                  Invoice Status
                </p>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Status</span>
                  <span className="font-medium text-foreground">{invoice.status}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Settlement</span>
                  <span className="font-medium text-foreground">{settlementLabel}</span>
                </div>
              </div>
            </div>

            {invoice.excessToReconcile !== '0.00' ? (
              <p className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                Excess received LKR {invoice.excessToReconcile}. Review a refund. Payments were not rewritten.
              </p>
            ) : null}

            {/* Line Items Table */}
            <div className="overflow-hidden rounded-2xl border border-white/75 bg-white/55 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]">
              <table className="w-full text-xs">
                <thead className="border-b border-white/50 bg-white/40 text-muted-foreground dark:border-white/10 dark:bg-white/[0.03]">
                  <tr>
                    <th className="px-4 py-2.5 text-left text-[11px] font-semibold tracking-wider uppercase">
                      Description
                    </th>
                    <th className="px-4 py-2.5 text-right text-[11px] font-semibold tracking-wider uppercase">
                      Amount (LKR)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/50 dark:divide-white/10">
                  {invoice.items.map((item, index) => (
                    <tr key={`${item.description}-${index}`} className="transition-colors hover:bg-white/50 dark:hover:bg-white/[0.03]">
                      <td className="px-4 py-3 text-foreground">
                        {item.description}
                        {item.quantity > 1 ? ` × ${item.quantity}` : ''}
                      </td>
                      {editableDraft ? (
                        <td className="px-4 py-2 text-right">
                          <label className="sr-only" htmlFor={`price-${index}`}>
                            Unit price for {item.description}
                          </label>
                          <Input
                            id={`price-${index}`}
                            className="ml-auto h-7 w-28 rounded-full border-white/80 bg-white/85 px-3 text-right text-xs tabular-nums shadow-2xs dark:border-white/15 dark:bg-white/[0.08]"
                            inputMode="decimal"
                            value={draftPrices[index] ?? ''}
                            onChange={(event) =>
                              setDraftPrices((prices) =>
                                prices.map((p, i) => (i === index ? event.target.value : p)),
                              )
                            }
                          />
                        </td>
                      ) : (
                        <td className="px-4 py-3 text-right font-medium text-foreground tabular-nums">
                          {item.lineTotal}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {editableDraft ? (
              <p className="text-xs text-muted-foreground">
                Draft: set each line&apos;s unit price (LKR), save, then issue the invoice.
              </p>
            ) : null}

            {/* Financial Summary (Discount & Tax hidden when zero) */}
            <div className="space-y-2 rounded-2xl border border-white/75 bg-white/55 p-4 text-xs backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span className="tabular-nums">{invoice.subtotal}</span>
              </div>
              {showDiscount ? (
                <div className="flex justify-between text-muted-foreground">
                  <span>Discount</span>
                  <span className="tabular-nums">- LKR {invoice.discountTotal}</span>
                </div>
              ) : null}
              {showTax ? (
                <div className="flex justify-between text-muted-foreground">
                  <span>Tax</span>
                  <span className="tabular-nums">LKR {invoice.taxTotal}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-white/60 pt-2 text-sm font-bold text-foreground dark:border-white/10">
                <span>Grand Total</span>
                <span className="text-emerald-600 tabular-nums dark:text-emerald-400">
                  LKR {invoice.invoiceTotal}
                </span>
              </div>
              <div className="flex justify-between pt-1 text-muted-foreground">
                <span>Paid Amount</span>
                <span className="tabular-nums">LKR {invoice.paid}</span>
              </div>
              <div className="flex justify-between font-medium text-foreground">
                <span>Balance</span>
                <span className="text-emerald-600 tabular-nums dark:text-emerald-400">
                  LKR {invoice.balance}
                </span>
              </div>
            </div>

            {/* Payment Details & Single Print Invoice Action */}
            <div className="flex flex-col gap-3 rounded-2xl border border-white/75 bg-white/55 p-4 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between dark:border-white/12 dark:bg-white/[0.04]">
              <div className="space-y-1 text-xs">
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <CreditCard className="size-3.5 text-[var(--doctor-accent-text,#2563EB)]" />
                  Payment Details
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
                  <span>
                    Payment Method:{' '}
                    <strong className="font-medium text-foreground">
                      {formatMethodList(invoice.payments)}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    Settlement Status:{' '}
                    <Badge
                      tone={settlementTone(invoice.status, invoice.settlement)}
                      className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                    >
                      {settlementLabel}
                    </Badge>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {editableDraft ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={savingDraft || !pricesChanged}
                    onClick={() => void saveDraftPrices(invoice)}
                    className="h-9 cursor-pointer rounded-full border-white/80 bg-white/75 px-4 text-xs font-semibold shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                  >
                    {savingDraft ? 'Saving…' : 'Save prices'}
                  </Button>
                ) : null}
                {invoice.status === 'DRAFT' ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={pricesChanged}
                    title={pricesChanged ? 'Save prices before issuing' : undefined}
                    className="h-9 cursor-pointer rounded-full bg-emerald-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
                    onClick={async () => {
                      setError(null);
                      try {
                        const issued = await api<Invoice>(`/clinic/invoices/${id}/issue`, {
                          method: 'POST',
                          json: {},
                        });
                        showInvoice(issued);
                        setMessage(`Issued ${issued.invoiceNumber}`);
                      } catch (err) {
                        setError(err instanceof ApiError ? err.message : 'Could not issue invoice');
                      }
                    }}
                  >
                    Issue invoice
                  </Button>
                ) : null}
                <PrintDocumentButton
                  path={`/clinic/invoices/${id}/print`}
                  label="Print Invoice"
                  title={`Invoice ${invoice.invoiceNumber ?? 'draft'}`}
                  description="Preview this invoice on this page, then print or save it as a PDF."
                  className="h-9 cursor-pointer rounded-full border-white/80 bg-white/75 px-4 text-xs font-semibold shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                />
              </div>
            </div>

            {error ? <p className="text-xs text-destructive">{error}</p> : null}
            {message ? <p className="text-xs text-primary">{message}</p> : null}
          </CardContent>
        </Card>

        {needsPayment ? (
          <Card className={cn(LIQUID_GLASS_CARD, 'h-fit')}>
            <CardHeader className="border-b border-white/60 pb-3 dark:border-white/10">
              <h2 className="text-base font-semibold">Record payment</h2>
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              <div>
                <Label htmlFor="payment-amount" className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Amount
                </Label>
                <Input
                  id="payment-amount"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  className="mt-1 h-9 rounded-full border-white/80 bg-white/75 px-3.5 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
                />
              </div>
              <div>
                <Label htmlFor="payment-method" className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Method
                </Label>
                <select
                  id="payment-method"
                  className="mt-1 h-9 w-full rounded-full border border-white/80 bg-white/75 px-3.5 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                >
                  <option value="CASH">Cash</option>
                  <option value="CARD_EXTERNAL">Card (external terminal)</option>
                  <option value="BANK_TRANSFER">Bank transfer</option>
                </select>
              </div>
              {method === 'CARD_EXTERNAL' ? (
                <div>
                  <Label htmlFor="payment-card-type" className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Card Type
                  </Label>
                  <select
                    id="payment-card-type"
                    className="mt-1 h-9 w-full rounded-full border border-white/80 bg-white/75 px-3.5 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
                    value={cardType}
                    onChange={(e) => setCardType(e.target.value as 'VISA' | 'MASTER' | 'AMEX')}
                  >
                    <option value="VISA">VISA</option>
                    <option value="MASTER">MASTER</option>
                    <option value="AMEX">AMEX</option>
                  </select>
                </div>
              ) : null}
              <div>
                <Label htmlFor="payment-account" className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  {method === 'CASH' ? 'Cash Drawer' : 'Bank Account'}
                </Label>
                <FinanceAccountSelect
                  id="payment-account"
                  method={method}
                  value={accountId}
                  onChange={setAccountId}
                  className="mt-1 h-9 w-full rounded-full border border-white/80 bg-white/75 px-3.5 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
                />
              </div>
              <Button
                type="button"
                disabled={paying || Number(amount) <= 0 || !Number.isFinite(Number(amount))}
                className="h-10 w-full cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                onClick={() => {
                  setError(null);
                  const num = Number(amount);
                  if (!Number.isFinite(num) || num <= 0) {
                    setError('Enter a valid payment amount greater than 0');
                    return;
                  }
                  setConfirmPayOpen(true);
                }}
              >
                Confirm payment
              </Button>
            </CardContent>
          </Card>
        ) : null}
      </div>

      <PaymentConfirmDialog
        open={confirmPayOpen}
        onOpenChange={setConfirmPayOpen}
        title="Confirm Invoice Payment"
        description="Please verify the payment details before recording."
        amount={amount}
        loading={paying}
        confirmLabel="Confirm & Pay"
        rows={[
          { label: 'Patient', value: invoice.patientName },
          { label: 'Invoice No', value: invoice.invoiceNumber ?? 'Draft' },
          { label: 'Method', value: PAYMENT_METHOD_LABELS[method] ?? method },
        ]}
        onConfirm={async () => {
          setPaying(true);
          setError(null);
          try {
            const paid = await api<Invoice>(`/clinic/invoices/${id}/payments`, {
              method: 'POST',
              json: {
                amount,
                method,
                cardType: method === 'CARD_EXTERNAL' ? cardType : undefined,
                accountId: accountId || undefined,
                idempotencyKey: payKey.current,
              },
            });
            payKey.current = crypto.randomUUID();
            showInvoice(paid);
            setAmount(paid.balance);
            setConfirmPayOpen(false);
            setMessage('Payment recorded');
          } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Payment was not recorded');
          } finally {
            setPaying(false);
          }
        }}
      />
    </div>
  );
}
