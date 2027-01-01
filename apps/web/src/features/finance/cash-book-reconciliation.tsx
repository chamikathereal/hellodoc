import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatAmount, type CashBookReconciliationRow } from '@/features/finance/finance-api';

type Props = {
  rows: {
    openingBalance: CashBookReconciliationRow;
    salesRevenue: CashBookReconciliationRow;
    oldCreditCollected: CashBookReconciliationRow;
    cashOutflows: CashBookReconciliationRow;
    netTotal: CashBookReconciliationRow;
  };
  expectedCashInTill: number;
  livePhysicalBalance: number;
  isClosed: boolean;
};

function fmtSigned(value: number, prefix: '+' | '-' | '' = ''): string {
  if (!value) return '—';
  return `${prefix ? `${prefix} ` : ''}${formatAmount(Math.abs(value))}`;
}

function rowTotalNoCredit(r: CashBookReconciliationRow): number {
  return Math.round((r.cash + r.card + r.bankTransfer + r.cheque + Number.EPSILON) * 100) / 100;
}

export function CashBookReconciliation({
  rows,
  expectedCashInTill,
  livePhysicalBalance,
  isClosed,
}: Props) {
  const variance = Math.round((livePhysicalBalance - expectedCashInTill + Number.EPSILON) * 100) / 100;
  const varianceLabel =
    variance > 0 ? 'Excess (LKR)' : variance < 0 ? 'Shortage (LKR)' : 'Variance — Matched (LKR)';
  const varianceClass =
    variance > 0
      ? 'border-emerald-500/40 bg-emerald-50/70 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300'
      : variance < 0
        ? 'border-rose-500/40 bg-rose-50/70 text-rose-700 dark:bg-rose-950/30 dark:text-rose-300'
        : 'border-border bg-muted/30 text-foreground';

  const matrixRows: Array<{
    label: string;
    data: CashBookReconciliationRow;
    sign: '+' | '-' | '';
    tone: string;
  }> = [
    { label: 'Opening Balance', data: rows.openingBalance, sign: '+', tone: 'text-emerald-600 dark:text-emerald-400' },
    { label: 'Sales Revenue', data: rows.salesRevenue, sign: '+', tone: 'text-emerald-600 dark:text-emerald-400' },
    { label: 'Cash Drawer Outflows', data: rows.cashOutflows, sign: '-', tone: 'text-rose-600 dark:text-rose-400' },
  ];

  const netCash = rows.netTotal.cash;
  const netCard = rows.netTotal.card;
  const netBank = rows.netTotal.bankTransfer;
  const netCheque = rows.netTotal.cheque;
  const netTotal = Math.round((netCash + netCard + netBank + netCheque + Number.EPSILON) * 100) / 100;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold">Cash Reconciliation Summary</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full min-w-[600px] border-collapse text-xs">
            <thead>
              <tr className="bg-amber-300/80 text-slate-900 dark:bg-amber-500/25 dark:text-amber-100">
                <th className="px-3 py-2 text-left font-semibold">Description</th>
                <th className="px-3 py-2 text-right font-semibold">Cash (LKR)</th>
                <th className="px-3 py-2 text-right font-semibold">Card (LKR)</th>
                <th className="px-3 py-2 text-right font-semibold">Bank Transfer (LKR)</th>
                <th className="px-3 py-2 text-right font-semibold">Cheque (LKR)</th>
                <th className="px-3 py-2 text-right font-semibold">Total (LKR)</th>
              </tr>
            </thead>
            <tbody>
              {matrixRows.map((r) => {
                const total = rowTotalNoCredit(r.data);
                return (
                  <tr key={r.label} className="border-t border-border/60">
                    <td className="px-3 py-2 font-medium">{r.label}</td>
                    <td className={`px-3 py-2 text-right tabular-nums ${r.data.cash ? r.tone : 'text-muted-foreground'}`}>
                      {fmtSigned(r.data.cash, r.sign)}
                    </td>
                    <td className={`px-3 py-2 text-right tabular-nums ${r.data.card ? r.tone : 'text-muted-foreground'}`}>
                      {fmtSigned(r.data.card, r.sign)}
                    </td>
                    <td className={`px-3 py-2 text-right tabular-nums ${r.data.bankTransfer ? r.tone : 'text-muted-foreground'}`}>
                      {fmtSigned(r.data.bankTransfer, r.sign)}
                    </td>
                    <td className={`px-3 py-2 text-right tabular-nums ${r.data.cheque ? r.tone : 'text-muted-foreground'}`}>
                      {fmtSigned(r.data.cheque, r.sign)}
                    </td>
                    <td className={`px-3 py-2 text-right font-semibold tabular-nums ${total ? r.tone : 'text-muted-foreground'}`}>
                      {fmtSigned(total, r.sign)}
                    </td>
                  </tr>
                );
              })}
              <tr className="border-t-2 border-border bg-muted/40 font-bold">
                <td className="px-3 py-2.5 uppercase tracking-wide">Net Total</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{formatAmount(netCash)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{formatAmount(netCard)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{formatAmount(netBank)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{formatAmount(netCheque)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{formatAmount(netTotal)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">
              Expected cash in till (LKR)
            </div>
            <div className="mt-1 text-lg font-bold tabular-nums">
              {formatAmount(expectedCashInTill)}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">
              Physical closing balance (LKR) {isClosed ? '· Saved' : '· Live count'}
            </div>
            <div className="mt-1 text-lg font-bold tabular-nums">
              {formatAmount(livePhysicalBalance)}
            </div>
          </div>
          <div className={`rounded-lg border p-3 ${varianceClass}`}>
            <div className="text-[11px] font-medium">{varianceLabel}</div>
            <div className="mt-1 text-lg font-bold tabular-nums">{formatAmount(variance)}</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
