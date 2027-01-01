import { Banknote, Building2, CheckCircle2, CreditCard, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FinanceAccountSelect } from '@/features/finance/finance-account-select';

export type CheckoutPaymentMethod = 'CASH' | 'CARD_EXTERNAL' | 'BANK_TRANSFER';
export type CardType = 'VISA' | 'MASTER' | 'AMEX';

export const CARD_TYPE_OPTIONS: CardType[] = ['VISA', 'MASTER', 'AMEX'];

export type SplitPaymentLine = {
  id: string;
  method: CheckoutPaymentMethod;
  amount: string;
  accountId: string;
  cardType?: CardType;
};

const METHOD_META: Record<
  CheckoutPaymentMethod,
  { label: string; shortLabel: string; Icon: typeof Banknote }
> = {
  CASH: { label: 'Cash', shortLabel: 'Cash', Icon: Banknote },
  CARD_EXTERNAL: { label: 'Card (POS)', shortLabel: 'Card', Icon: CreditCard },
  BANK_TRANSFER: { label: 'Bank Transfer', shortLabel: 'Bank', Icon: Building2 },
};

export function formatCheckoutMethods(methods: CheckoutPaymentMethod[]): string {
  const unique = Array.from(new Set(methods));
  return unique.map((m) => METHOD_META[m]?.shortLabel ?? m).join(' + ');
}

export function createSplitLine(
  method: CheckoutPaymentMethod,
  amount = '',
): SplitPaymentLine {
  return {
    id: crypto.randomUUID(),
    method,
    amount,
    accountId: '',
    cardType: method === 'CARD_EXTERNAL' ? 'VISA' : undefined,
  };
}

export function getSplitTotals(lines: SplitPaymentLine[], grandTotal: number) {
  const allocated = lines.reduce((sum, line) => {
    const val = Number.parseFloat(line.amount);
    return sum + (Number.isFinite(val) && val > 0 ? val : 0);
  }, 0);
  const roundedAllocated = Math.round(allocated * 100) / 100;
  const roundedTotal = Math.round(grandTotal * 100) / 100;
  const remaining = Math.round((roundedTotal - roundedAllocated) * 100) / 100;
  const hasInvalidLine = lines.some((line) => {
    const val = Number.parseFloat(line.amount);
    return !Number.isFinite(val) || val <= 0;
  });
  return {
    allocated: roundedAllocated,
    remaining,
    isOverpaid: remaining < -0.005,
    isBalanced: Math.abs(remaining) <= 0.005,
    hasInvalidLine,
  };
}

type Props = {
  grandTotal: number;
  allowedMethods?: CheckoutPaymentMethod[];
  paymentMethod: CheckoutPaymentMethod;
  onPaymentMethodChange: (method: CheckoutPaymentMethod) => void;
  cardType?: CardType;
  onCardTypeChange?: (cardType: CardType) => void;
  accountId: string;
  onAccountIdChange: (id: string) => void;
  tenderedCash: string;
  onTenderedCashChange: (val: string) => void;
  splitEnabled: boolean;
  onSplitEnabledChange: (enabled: boolean) => void;
  splitLines: SplitPaymentLine[];
  onSplitLinesChange: (lines: SplitPaymentLine[]) => void;
  cashInputLabel?: string;
  glass?: boolean;
};

export function CheckoutPaymentPanel({
  grandTotal,
  allowedMethods = ['CASH', 'CARD_EXTERNAL', 'BANK_TRANSFER'],
  paymentMethod,
  onPaymentMethodChange,
  cardType = 'VISA',
  onCardTypeChange,
  accountId,
  onAccountIdChange,
  tenderedCash,
  onTenderedCashChange,
  splitEnabled,
  onSplitEnabledChange,
  splitLines,
  onSplitLinesChange,
  cashInputLabel = 'Amount Payable (LKR)',
  glass = false,
}: Props) {
  const tenderedNumber =
    tenderedCash.trim() === '' ? grandTotal : Number.parseFloat(tenderedCash) || 0;
  const isShortCash =
    !splitEnabled &&
    paymentMethod === 'CASH' &&
    tenderedCash.trim() !== '' &&
    tenderedNumber < grandTotal;
  const changeDue =
    !splitEnabled && paymentMethod === 'CASH' && tenderedNumber > grandTotal
      ? tenderedNumber - grandTotal
      : 0;

  const splitTotals = getSplitTotals(splitLines, grandTotal);

  const handleToggleSplit = () => {
    if (!splitEnabled) {
      const firstMethod = allowedMethods[0] ?? 'CASH';
      const secondMethod =
        allowedMethods.find((m) => m !== firstMethod) ?? firstMethod;
      const half = Math.floor((grandTotal / 2) * 100) / 100;
      const rest = Math.max(0, Math.round((grandTotal - half) * 100) / 100);
      onSplitLinesChange([
        createSplitLine(firstMethod, grandTotal > 0 ? half.toFixed(2) : ''),
        createSplitLine(secondMethod, grandTotal > 0 ? rest.toFixed(2) : ''),
      ]);
      onSplitEnabledChange(true);
    } else {
      onSplitEnabledChange(false);
    }
  };

  const parsePositiveAmount = (raw: string) => {
    const val = Number.parseFloat(raw);
    return Number.isFinite(val) && val > 0 ? val : 0;
  };

  const rebalanceLastLine = (lines: SplitPaymentLine[]): SplitPaymentLine[] => {
    if (lines.length < 2) return lines;
    const lastIndex = lines.length - 1;
    const otherSum = lines.reduce(
      (sum, line, idx) => (idx === lastIndex ? sum : sum + parsePositiveAmount(line.amount)),
      0,
    );
    const remaining = Math.max(0, Math.round((grandTotal - otherSum) * 100) / 100);
    return lines.map((line, idx) =>
      idx === lastIndex
        ? { ...line, amount: grandTotal > 0 ? remaining.toFixed(2) : '' }
        : line,
    );
  };

  const updateLine = (id: string, patch: Partial<SplitPaymentLine>) => {
    onSplitLinesChange(
      splitLines.map((line) => (line.id === id ? { ...line, ...patch } : line)),
    );
  };

  const updateLineAmount = (index: number, amount: string) => {
    const next = splitLines.map((line, idx) =>
      idx === index ? { ...line, amount } : line,
    );
    // Auto-calculate the last line whenever an earlier line changes.
    onSplitLinesChange(index < next.length - 1 ? rebalanceLastLine(next) : next);
  };

  const removeLine = (id: string) => {
    if (splitLines.length <= 1) return;
    const remainingLines = splitLines.filter((line) => line.id !== id);
    onSplitLinesChange(rebalanceLastLine(remainingLines));
  };

  const addLine = () => {
    if (splitLines.length >= 10) return;
    const rem = splitTotals.remaining > 0 ? splitTotals.remaining.toFixed(2) : '';
    const nextMethod = allowedMethods[splitLines.length % allowedMethods.length] ?? 'CASH';
    onSplitLinesChange([...splitLines, createSplitLine(nextMethod, rem)]);
  };

  return (
    <div className="shrink-0 space-y-2.5 pt-1">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-medium text-muted-foreground">Payment Method</Label>
        <button
          type="button"
          onClick={handleToggleSplit}
          className={`text-[11px] font-medium transition-colors cursor-pointer ${
            splitEnabled
              ? 'text-muted-foreground hover:text-foreground underline'
              : 'text-primary hover:underline'
          }`}
        >
          {splitEnabled ? 'Use single payment' : '+ Split payment'}
        </button>
      </div>

      {!splitEnabled ? (
        <>
          <div className="grid grid-cols-3 gap-2">
            {allowedMethods.map((m) => {
              const meta = METHOD_META[m];
              const Icon = meta.Icon;
              const active = paymentMethod === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    onPaymentMethodChange(m);
                    onAccountIdChange('');
                  }}
                  className={`relative flex items-center justify-center gap-1.5 border px-2 py-2 text-xs transition-all cursor-pointer ${
                    glass
                      ? active
                        ? 'rounded-full border-[var(--doctor-accent,#2563EB)]/35 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] font-semibold text-[var(--doctor-accent-text,#2563EB)] shadow-2xs'
                        : 'rounded-full border-white/80 bg-white/65 text-slate-700 hover:bg-white dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200'
                      : active
                        ? 'rounded-xl border-primary bg-primary/10 font-semibold text-primary'
                        : 'rounded-xl border-border text-muted-foreground hover:bg-muted/50'
                  }`}
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span className="truncate">{meta.label}</span>
                  {active ? (
                    <CheckCircle2
                      className={`size-3.5 shrink-0 ${
                        glass ? 'text-[var(--doctor-accent-text,#2563EB)]' : 'text-primary'
                      }`}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          {paymentMethod === 'CASH' ? (
            <div className="space-y-2">
              <div
                className={`flex items-center justify-between gap-2 border px-3 py-1.5 text-xs ${
                  glass
                    ? 'rounded-full border-white/80 bg-white/55 px-4 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.05]'
                    : 'rounded-xl border-border bg-muted/25'
                }`}
              >
                <span className="shrink-0 text-muted-foreground">{cashInputLabel}</span>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={tenderedCash}
                  onChange={(e) => onTenderedCashChange(e.target.value)}
                  placeholder={grandTotal.toFixed(2)}
                  className={`h-7 w-32 text-right text-xs tabular-nums ${
                    glass
                      ? 'rounded-full border-white/80 bg-white/85 shadow-2xs dark:border-white/15 dark:bg-white/[0.08]'
                      : ''
                  }`}
                />
              </div>
              <div
                className={`flex items-center justify-between border px-3.5 py-2 ${
                  glass ? 'rounded-2xl backdrop-blur-sm' : 'rounded-xl py-1.5'
                } ${
                  isShortCash
                    ? 'border-destructive/30 bg-destructive/5'
                    : 'border-emerald-500/25 bg-emerald-500/10'
                }`}
              >
                <span className="text-xs font-medium text-muted-foreground">Change Due</span>
                <span
                  className={`text-sm font-bold tabular-nums ${
                    isShortCash
                      ? 'text-destructive'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {isShortCash ? 'Insufficient Cash' : `LKR ${changeDue.toFixed(2)}`}
                </span>
              </div>
            </div>
          ) : (
            <div
              className={`space-y-2 border px-3 py-2 ${
                glass
                  ? 'rounded-2xl border-white/75 bg-white/50 px-3.5 py-2.5 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]'
                  : 'rounded-xl border-border bg-muted/20'
              }`}
            >
              {paymentMethod === 'CARD_EXTERNAL' && onCardTypeChange ? (
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Card Type</Label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {CARD_TYPE_OPTIONS.map((ct) => {
                      const active = cardType === ct;
                      return (
                        <button
                          key={ct}
                          type="button"
                          onClick={() => onCardTypeChange(ct)}
                          className={`h-7 cursor-pointer border text-[11px] font-semibold transition-all ${
                            glass
                              ? active
                                ? 'rounded-full border-[var(--doctor-accent,#2563EB)]/40 bg-[var(--doctor-accent,#2563EB)] text-[var(--doctor-accent-fg,#FFFFFF)] shadow-2xs'
                                : 'rounded-full border-white/80 bg-white/70 text-slate-700 hover:bg-white dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200'
                              : active
                                ? 'rounded-md border-primary bg-primary text-primary-foreground'
                                : 'rounded-md border-border bg-background text-muted-foreground hover:bg-muted/50'
                          }`}
                        >
                          {ct}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  Bank Account
                </Label>
                <FinanceAccountSelect
                  method={paymentMethod}
                  value={accountId}
                  onChange={onAccountIdChange}
                  className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                />
              </div>
            </div>
          )}
        </>
      ) : (
        <div
          className={`space-y-2 border p-2.5 ${
            glass
              ? 'rounded-2xl border-white/75 bg-white/50 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]'
              : 'rounded-xl border-border bg-muted/20'
          }`}
        >
          <div className="max-h-48 space-y-2 overflow-y-auto pr-0.5">
            {splitLines.map((line, index) => (
              <div
                key={line.id}
                className={`space-y-1.5 border p-2.5 ${
                  glass
                    ? 'rounded-2xl border-white/80 bg-white/70 shadow-2xs dark:border-white/12 dark:bg-white/[0.05]'
                    : 'rounded-lg border-border/80 bg-background p-2'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <select
                    value={line.method}
                    onChange={(e) => {
                      const nextMethod = e.target.value as CheckoutPaymentMethod;
                      updateLine(line.id, {
                        method: nextMethod,
                        accountId: '',
                        cardType: nextMethod === 'CARD_EXTERNAL' ? line.cardType ?? 'VISA' : undefined,
                      });
                    }}
                    className={`h-8 flex-1 border px-3 text-xs ${
                      glass
                        ? 'rounded-full border-white/80 bg-white/85 shadow-2xs dark:border-white/15 dark:bg-white/[0.08]'
                        : 'rounded-md border-input bg-background px-2'
                    }`}
                  >
                    {allowedMethods.map((m) => (
                      <option key={m} value={m}>
                        {METHOD_META[m].label}
                      </option>
                    ))}
                  </select>
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={line.amount}
                    onChange={(e) => updateLineAmount(index, e.target.value)}
                    placeholder="0.00"
                    aria-label={`Payment line ${index + 1} amount`}
                    className={`h-8 w-28 text-right text-xs tabular-nums ${
                      glass
                        ? 'rounded-full border-white/80 bg-white/85 shadow-2xs dark:border-white/15 dark:bg-white/[0.08]'
                        : ''
                    }`}
                  />
                  {splitLines.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeLine(line.id)}
                      aria-label="Remove payment line"
                      className={`flex size-8 shrink-0 cursor-pointer items-center justify-center text-muted-foreground hover:bg-destructive/10 hover:text-destructive ${
                        glass ? 'rounded-full' : 'rounded-md'
                      }`}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  ) : null}
                </div>
                {line.method === 'CARD_EXTERNAL' ? (
                  <div className="grid grid-cols-3 gap-1">
                    {CARD_TYPE_OPTIONS.map((ct) => {
                      const active = (line.cardType ?? 'VISA') === ct;
                      return (
                        <button
                          key={ct}
                          type="button"
                          onClick={() => updateLine(line.id, { cardType: ct })}
                          className={`h-6 cursor-pointer border text-[10px] font-semibold transition-all ${
                            glass
                              ? active
                                ? 'rounded-full border-[var(--doctor-accent,#2563EB)]/40 bg-[var(--doctor-accent,#2563EB)] text-[var(--doctor-accent-fg,#FFFFFF)]'
                                : 'rounded-full border-white/80 bg-white/70 text-slate-700 hover:bg-white dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200'
                              : active
                                ? 'rounded-md border-primary bg-primary text-primary-foreground'
                                : 'rounded-md border-border bg-background text-muted-foreground hover:bg-muted/50'
                          }`}
                        >
                          {ct}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
                <FinanceAccountSelect
                  method={line.method}
                  value={line.accountId}
                  onChange={(nextAccountId) =>
                    updateLine(line.id, { accountId: nextAccountId })
                  }
                  className={`h-8 w-full border px-3 text-[11px] ${
                    glass
                      ? 'rounded-full border-white/80 bg-white/85 shadow-2xs dark:border-white/15 dark:bg-white/[0.08]'
                      : 'h-7 rounded-md border-input bg-background px-2'
                  }`}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addLine}
              disabled={splitLines.length >= 10}
              className={`h-7 cursor-pointer gap-1 px-2.5 text-[11px] ${
                glass
                  ? 'rounded-full border-white/80 bg-white/75 font-semibold shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]'
                  : 'px-2'
              }`}
            >
              <Plus className="size-3" />
              Add Line
            </Button>
            <div className="text-right text-[11px] tabular-nums">
              <span className="text-muted-foreground">Paid: </span>
              <span className="font-semibold">LKR {splitTotals.allocated.toFixed(2)}</span>
              {splitTotals.isOverpaid ? (
                <span className="ml-2 font-semibold text-destructive">
                  Over by LKR {Math.abs(splitTotals.remaining).toFixed(2)}
                </span>
              ) : splitTotals.remaining > 0.005 ? (
                <span className="ml-2 font-semibold text-amber-600 dark:text-amber-400">
                  Due: LKR {splitTotals.remaining.toFixed(2)}
                </span>
              ) : (
                <span className="ml-2 font-semibold text-emerald-600 dark:text-emerald-400">
                  Balanced
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
