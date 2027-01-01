import { Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { CASH_BOOK_DENOMINATIONS, formatAmount } from '@/features/finance/finance-api';

type Props = {
  denominations: Record<string, number>;
  readOnly: boolean;
  saving?: boolean;
  hasUnsavedChanges?: boolean;
  onChange: (denomKey: string, count: number) => void;
  onSaveDraft?: () => void;
};

export function CashBookDenominationCounter({
  denominations,
  readOnly,
  saving = false,
  hasUnsavedChanges = false,
  onChange,
  onSaveDraft,
}: Props) {
  const total = CASH_BOOK_DENOMINATIONS.reduce(
    (sum, d) => sum + d * (Number(denominations[String(d)] ?? 0) || 0),
    0,
  );

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold uppercase tracking-wide">
          Closing Cash Balance
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] border-collapse text-sm">
            <thead>
              <tr className="border-y border-border/70 bg-muted/40 text-xs font-semibold text-muted-foreground">
                <th className="px-4 py-2.5 text-left">Denomination (LKR)</th>
                <th className="px-4 py-2.5 text-center">Count</th>
                <th className="px-4 py-2.5 text-right">Subtotal (LKR)</th>
              </tr>
            </thead>
            <tbody>
              {CASH_BOOK_DENOMINATIONS.map((denom) => {
                const key = String(denom);
                const count = Number(denominations[key] ?? 0) || 0;
                const subtotal = denom * count;
                return (
                  <tr key={denom} className="border-b border-border/60">
                    <td className="px-4 py-2 font-medium tabular-nums">
                      {denom.toLocaleString('en-LK')}
                    </td>
                    <td className="px-4 py-1.5 text-center">
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        disabled={readOnly}
                        value={count === 0 ? '' : count}
                        placeholder="0"
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            onChange(key, 0);
                            return;
                          }
                          const parsed = Math.max(0, Math.floor(Number(raw)));
                          onChange(key, Number.isFinite(parsed) ? parsed : 0);
                        }}
                        className="mx-auto h-8 w-24 text-center tabular-nums"
                      />
                    </td>
                    <td className="px-4 py-2 text-right font-medium tabular-nums">
                      {formatAmount(subtotal)}
                    </td>
                  </tr>
                );
              })}
              <tr className="border-b border-border/60 bg-muted/20 font-semibold">
                <td colSpan={2} className="px-4 py-2.5 text-xs uppercase tracking-wide">
                  Total
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums text-primary">
                  {formatAmount(total)}
                </td>
              </tr>
              <tr className="bg-amber-300/80 font-bold text-slate-900 dark:bg-amber-500/25 dark:text-amber-100">
                <td colSpan={2} className="px-4 py-3 text-xs uppercase tracking-wide">
                  Physical Closing Balance
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{formatAmount(total)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {!readOnly && onSaveDraft ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 bg-muted/20 px-4 py-3">
            <p className="text-xs text-muted-foreground">
              {hasUnsavedChanges
                ? 'You have unsaved counts.'
                : 'Counts are saved as draft until you close the drawer.'}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving || !hasUnsavedChanges}
              onClick={onSaveDraft}
            >
              {saving ? (
                <Loader2 className="mr-1.5 size-3.5 animate-spin" />
              ) : (
                <Save className="mr-1.5 size-3.5" />
              )}
              Save Draft
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
