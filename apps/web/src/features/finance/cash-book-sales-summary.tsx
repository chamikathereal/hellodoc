import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatAmount, formatLkr } from '@/features/finance/finance-api';

type SalesSummaryProps = {
  cash: number;
  card: number;
  visa?: number;
  master?: number;
  amex?: number;
  otherCard?: number;
  bankTransfer: number;
  cheque: number;
  bankCardTotal: number;
  totalSale: number;
};

export function CashBookSalesSummary({
  cash,
  visa = 0,
  master = 0,
  amex = 0,
  otherCard = 0,
  bankTransfer,
  cheque,
  bankCardTotal,
}: SalesSummaryProps) {
  const bankRows = [
    { label: 'VISA', value: visa },
    { label: 'MASTER', value: master },
    { label: 'AMEX', value: amex },
    ...(otherCard > 0 ? [{ label: 'OTHER CARD', value: otherCard }] : []),
    { label: 'BANK TRANSFER', value: bankTransfer },
    { label: 'CHEQUE', value: cheque },
  ];
  const collectedTotal = Math.round((cash + bankCardTotal + Number.EPSILON) * 100) / 100;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold">Daily Sales Summary</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <thead>
              <tr className="bg-amber-300/80 text-[11px] font-bold uppercase tracking-wide text-slate-900 dark:bg-amber-500/25 dark:text-amber-100">
                <th className="w-1/4 border-r border-border/60 px-4 py-2 text-center">Cash</th>
                <th className="w-1/2 border-r border-border/60 px-4 py-2 text-center" colSpan={2}>
                  Bank / Card
                </th>
                <th className="w-1/4 px-4 py-2 text-center">Total Sale</th>
              </tr>
            </thead>
            <tbody>
              {bankRows.map((row, idx) => (
                <tr key={row.label} className="border-t border-border/60">
                  {idx === 0 ? (
                    <td
                      rowSpan={bankRows.length}
                      className="border-r border-border/60 px-4 py-3 text-right align-middle text-sm font-medium tabular-nums"
                    >
                      {cash > 0 ? formatAmount(cash) : '—'}
                    </td>
                  ) : null}
                  <td className="w-40 border-r border-border/60 bg-amber-200/50 px-3 py-2 text-xs font-semibold text-slate-900 dark:bg-amber-500/15 dark:text-amber-100">
                    {row.label}
                  </td>
                  <td className="border-r border-border/60 px-4 py-2 text-right text-sm tabular-nums">
                    {row.value > 0 ? formatAmount(row.value) : ''}
                  </td>
                  {idx === 0 ? (
                    <td
                      rowSpan={bankRows.length}
                      className="px-4 py-3 text-right align-middle text-sm font-semibold tabular-nums"
                    >
                      {formatAmount(collectedTotal)}
                    </td>
                  ) : null}
                </tr>
              ))}
              <tr className="border-t border-border font-bold">
                <td
                  colSpan={3}
                  className="bg-amber-300/80 px-4 py-2 text-right text-sm tabular-nums text-slate-900 dark:bg-amber-500/25 dark:text-amber-100"
                >
                  {formatLkr(bankCardTotal)}
                </td>
                <td className="bg-slate-900 px-4 py-2 text-right text-sm tabular-nums text-white dark:bg-slate-950">
                  {formatLkr(collectedTotal)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
