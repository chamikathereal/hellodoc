import { useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TablePagination } from '@/components/ui/table-pagination';
import { useClientPagination } from '@/features/inventory/hooks/use-pagination';
import {
  formatAmount,
  TX_CATEGORY_LABELS,
  type FinanceLedgerItem,
} from './finance-api';

type Props = {
  items: FinanceLedgerItem[];
  loading?: boolean;
  openingBalance?: number;
  closingBalance?: number;
  from?: string;
  to?: string;
  showAccount?: boolean;
};

function formatDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-LK', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function LedgerTable({
  items,
  loading,
  openingBalance: _openingBalance,
  closingBalance,
  from: _from,
  to,
  showAccount,
}: Props) {
  const colSpan = showAccount ? 9 : 8;
  const displayItems = useMemo(() => [...items].reverse(), [items]);
  const pager = useClientPagination(displayItems, 10);
  const totalCredit = useMemo(
    () => items.reduce((sum, r) => sum + (r.direction === 'CREDIT' ? r.amount : 0), 0),
    [items],
  );
  const totalDebit = useMemo(
    () => items.reduce((sum, r) => sum + (r.direction === 'DEBIT' ? r.amount : 0), 0),
    [items],
  );

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead className="whitespace-nowrap text-[11px]">DATE &amp; TIME</TableHead>
              <TableHead className="whitespace-nowrap text-[11px]">REFERENCE</TableHead>
              {showAccount ? (
                <TableHead className="whitespace-nowrap text-[11px]">ACCOUNT</TableHead>
              ) : null}
              <TableHead className="whitespace-nowrap text-[11px]">TYPE</TableHead>
              <TableHead className="text-[11px]">DESCRIPTION</TableHead>
              <TableHead className="whitespace-nowrap text-[11px]">PARTY</TableHead>
              <TableHead className="whitespace-nowrap text-right text-[11px] text-emerald-700 dark:text-emerald-400">
                CREDIT (LKR)
              </TableHead>
              <TableHead className="whitespace-nowrap text-right text-[11px] text-rose-700 dark:text-rose-400">
                DEBIT (LKR)
              </TableHead>
              <TableHead className="whitespace-nowrap text-right text-[11px]">
                BALANCE (LKR)
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {closingBalance !== undefined && !loading ? (
              <TableRow className="bg-muted/25 font-medium">
                <TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                  {to || '—'}
                </TableCell>
                <TableCell />
                {showAccount ? <TableCell /> : null}
                <TableCell />
                <TableCell className="text-xs font-semibold text-foreground">
                  Closing Balance
                </TableCell>
                <TableCell />
                <TableCell className="whitespace-nowrap text-right text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {totalCredit > 0 ? formatAmount(totalCredit) : '—'}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right text-xs font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                  {totalDebit > 0 ? formatAmount(totalDebit) : '—'}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right text-xs font-bold tabular-nums">
                  {formatAmount(closingBalance)}
                </TableCell>
              </TableRow>
            ) : null}

            {loading ? (
              <TableRow>
                <TableCell colSpan={colSpan} className="py-10 text-center text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" />
                    Loading ledger entries…
                  </span>
                </TableCell>
              </TableRow>
            ) : displayItems.length === 0 ? (
              <TableRow>
                <TableCell colSpan={colSpan} className="py-10 text-center text-sm text-muted-foreground">
                  No transactions found for the selected filters.
                </TableCell>
              </TableRow>
            ) : (
              pager.pagedItems.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {formatDateTime(row.txDate)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs font-medium">
                    {row.referenceNo}
                  </TableCell>
                  {showAccount ? (
                    <TableCell className="whitespace-nowrap text-xs">{row.accountName}</TableCell>
                  ) : null}
                  <TableCell className="whitespace-nowrap">
                    <Badge variant="outline" className="text-[10px]">
                      {TX_CATEGORY_LABELS[row.txCategory] ?? row.txCategory}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-xs" title={row.description}>
                    {row.description}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {row.partyName || '—'}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right text-xs font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                    {row.direction === 'CREDIT' ? formatAmount(row.amount) : '—'}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right text-xs font-medium tabular-nums text-rose-600 dark:text-rose-400">
                    {row.direction === 'DEBIT' ? formatAmount(row.amount) : '—'}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right text-xs font-semibold tabular-nums">
                    {formatAmount(row.balanceAfter)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      {!loading && pager.total > 0 ? (
        <TablePagination
          total={pager.total}
          limit={pager.limit}
          offset={pager.offset}
          pageSizeOptions={[10, 20, 30, 50]}
          onPageChange={pager.setOffset}
          onLimitChange={pager.onLimitChange}
          variant="pill"
        />
      ) : null}
    </div>
  );
}
