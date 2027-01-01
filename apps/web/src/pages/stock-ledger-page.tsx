import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Calendar, CheckCircle2, Info, RotateCcw } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { SearchableSelect } from '@/features/inventory/components/searchable-select';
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
import type {
  StockItem,
  StockLedgerCounts,
  StockLedgerResponse,
} from '@/features/inventory/types';
import { clinicTodayIso } from '@/features/sessions/utils/session-formatters';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

const LEDGER_FILTER_PILLS: {
  value: keyof StockLedgerCounts;
  label: string;
}[] = [
  { value: 'ALL', label: 'All' },
  { value: 'GRN', label: 'GRN (In)' },
  { value: 'SELL', label: 'Sell (Out)' },
  { value: 'EXPIRED_WRITEOFF', label: 'Expired Write-off' },
  { value: 'ADJUSTMENT', label: 'Adjustment' },
];

function formatLedgerDateLabel(isoDate: string) {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatQty(value: number) {
  return value.toLocaleString('en-US');
}

export function StockLedgerPage() {
  const today = useMemo(() => clinicTodayIso(), []);
  const [stockItemId, setStockItemId] = useState('ALL');
  const [inOutType, setInOutType] = useState<keyof StockLedgerCounts>('ALL');
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);

  const { data: itemsData } = useQuery({
    queryKey: ['inventory-stock-items', ''],
    queryFn: () => api<{ items: StockItem[] }>('/clinic/inventory/stock-items'),
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['inventory-stock-ledger', stockItemId, inOutType, fromDate, toDate],
    queryFn: () => {
      const params = new URLSearchParams();
      if (stockItemId !== 'ALL') params.set('stockItemId', stockItemId);
      if (inOutType !== 'ALL') params.set('inOutType', inOutType);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return api<StockLedgerResponse>(`/clinic/inventory/stock-ledger${qs}`);
    },
  });

  const stockItems = itemsData?.items ?? [];
  const selectedItem = useMemo(
    () => stockItems.find((item) => item.id === stockItemId) ?? null,
    [stockItems, stockItemId],
  );
  const entries = data?.items ?? [];
  const counts = data?.counts;
  const isRangeMode =
    stockItemId !== 'ALL' &&
    Boolean(fromDate) &&
    Boolean(toDate) &&
    data?.openingBalance !== undefined &&
    data?.closingBalance !== undefined;
  const entriesPager = useClientPagination(entries);

  const unitLabel = selectedItem?.measurementType?.toLowerCase() ?? 'units';
  const netQty = useMemo(
    () => entries.reduce((sum, entry) => sum + entry.creditQty - entry.debitQty, 0),
    [entries],
  );

  const clearFilters = () => {
    setStockItemId('ALL');
    setInOutType('ALL');
    setFromDate(today);
    setToDate(today);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={cn(GLASS_ICON_CIRCLE, 'size-10')}>
            <BookOpen className="size-5 text-[var(--doctor-accent-text,#2563EB)]" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Stock Ledger</h1>
            <p className="text-xs text-muted-foreground">
              {selectedItem ? (
                <>
                  Product:{' '}
                  <span className="font-semibold text-foreground">{selectedItem.name}</span>{' '}
                  <span className="text-muted-foreground">
                    ({selectedItem.brandName} · {selectedItem.measurementType})
                  </span>
                </>
              ) : (
                '100% automated stock movement history generated from GRNs (In) and POS sales (Out).'
              )}
            </p>
          </div>
        </div>

        {isRangeMode ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5 rounded-2xl border border-sky-200/80 bg-sky-50/75 px-3.5 py-2 backdrop-blur-sm dark:border-sky-800/60 dark:bg-sky-950/30">
              <div className="flex size-8 items-center justify-center rounded-full bg-sky-500/15 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300">
                <Calendar className="size-4" />
              </div>
              <div className="leading-tight">
                <div className="text-[11px] font-medium text-sky-700 dark:text-sky-300">
                  Opening Balance
                </div>
                <div className="text-sm font-bold text-foreground tabular-nums">
                  {formatQty(data.openingBalance!)} {unitLabel}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/75 px-3.5 py-2 backdrop-blur-sm dark:border-emerald-800/60 dark:bg-emerald-950/30">
              <div className="flex size-8 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                <CheckCircle2 className="size-4" />
              </div>
              <div className="leading-tight">
                <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  Closing Balance
                </div>
                <div className="text-sm font-bold text-foreground tabular-nums">
                  {formatQty(data.closingBalance!)} {unitLabel}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/60 px-3.5 py-2 text-xs text-muted-foreground backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.04]">
            <Info className="size-3.5 shrink-0 text-[var(--doctor-accent-text,#2563EB)]" />
            <span>Select a stock item to view Opening &amp; Closing Balance</span>
          </div>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>
            {error instanceof ApiError ? error.message : 'Failed to load stock ledger'}
          </AlertDescription>
        </Alert>
      )}

      <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
        <CardHeader className="space-y-4 border-b border-white/60 pb-4 dark:border-white/10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1 sm:max-w-md">
              <SearchableSelect
                value={stockItemId}
                onValueChange={setStockItemId}
                options={[
                  { value: 'ALL', label: 'All Stock Items' },
                  ...stockItems.map((item) => ({
                    value: item.id,
                    label: `${item.name} (${item.brandName})`,
                  })),
                ]}
                placeholder="Filter by item"
                searchPlaceholder="Search stock item..."
                triggerClassName="h-9 rounded-full border-white/80 bg-white/75 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
              />
            </div>

            <div className="w-full sm:w-72">
              <DateRangePicker
                value={{ from: fromDate, to: toDate }}
                onChange={({ from, to }) => {
                  setFromDate(from);
                  setToDate(to);
                }}
                placeholder="Select date range"
                triggerClassName="rounded-full border-white/80 bg-white/75 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
              />
            </div>

            <Button
              onClick={clearFilters}
              title="Reset filters"
              className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3.5 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)] sm:ml-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {LEDGER_FILTER_PILLS.map((pill) => {
                const count = counts?.[pill.value] ?? 0;
                const active = inOutType === pill.value;
                return (
                  <button
                    key={pill.value}
                    type="button"
                    className={cn(
                      'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-all',
                      active
                        ? 'border-[var(--doctor-accent,#2563EB)]/35 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] text-[var(--doctor-accent-text,#2563EB)] shadow-2xs'
                        : 'border-white/80 bg-white/65 text-slate-700 hover:bg-white dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200',
                    )}
                    onClick={() => setInOutType(pill.value)}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={
                        active
                          ? 'rounded-full bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--doctor-accent-text,#2563EB)] tabular-nums'
                          : 'rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground tabular-nums dark:bg-white/10'
                      }
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {!isLoading && (
              <div className="text-xs text-muted-foreground tabular-nums">
                {entries.length} {entries.length === 1 ? 'row' : 'rows'}
                {isRangeMode && (
                  <>
                    {' '}
                    · net{' '}
                    <span
                      className={
                        netQty > 0
                          ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                          : netQty < 0
                            ? 'font-semibold text-destructive'
                            : 'font-semibold text-foreground'
                      }
                    >
                      {netQty > 0 ? `+${formatQty(netQty)}` : formatQty(netQty)} {unitLabel}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                  <TableHead className="h-10 w-10 py-2 text-center text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">#</TableHead>
                  <TableHead className="h-10 py-2 whitespace-nowrap text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">DATE &amp; TIME</TableHead>
                  {!isRangeMode && (
                    <TableHead className="h-10 py-2 whitespace-nowrap text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">ITEM NAME</TableHead>
                  )}
                  <TableHead className="h-10 py-2 whitespace-nowrap text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">BATCH NO / EXPIRY</TableHead>
                  <TableHead className="h-10 py-2 whitespace-nowrap text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">MOVEMENT TYPE</TableHead>
                  <TableHead className="h-10 py-2 whitespace-nowrap text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">REFERENCE</TableHead>
                  <TableHead className="h-10 py-2 whitespace-nowrap text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                    STOCK IN
                  </TableHead>
                  <TableHead className="h-10 py-2 whitespace-nowrap text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                    STOCK OUT
                  </TableHead>
                  <TableHead className="h-10 py-2 whitespace-nowrap text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                    {isRangeMode ? `BALANCE (${selectedItem?.measurementType.toUpperCase() ?? 'QTY'})` : 'BALANCE'}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell
                      colSpan={isRangeMode ? 8 : 9}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Loading stock ledger...
                    </TableCell>
                  </TableRow>
                ) : (
                  <>
                    {isRangeMode && (
                      <TableRow className="bg-sky-50/70 hover:bg-sky-50/70 dark:bg-sky-950/25 dark:hover:bg-sky-950/25">
                        <TableCell className="text-center text-xs text-muted-foreground">
                          —
                        </TableCell>
                        <TableCell
                          colSpan={2}
                          className="text-sm font-semibold text-sky-800 dark:text-sky-300"
                        >
                          Opening Balance ({formatLedgerDateLabel(fromDate)})
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">—</TableCell>
                        <TableCell className="text-xs text-muted-foreground">—</TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground">—</TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground">—</TableCell>
                        <TableCell className="text-right text-sm font-bold tabular-nums text-sky-800 dark:text-sky-300">
                          {formatQty(data.openingBalance!)}
                        </TableCell>
                      </TableRow>
                    )}

                    {entries.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={isRangeMode ? 8 : 9}
                          className="h-24 text-center text-muted-foreground"
                        >
                          {isRangeMode
                            ? 'No stock movements recorded in the selected date range.'
                            : 'No stock movements recorded yet.'}
                        </TableCell>
                      </TableRow>
                    ) : (
                      entriesPager.pagedItems.map((entry, idx) => (
                        <TableRow key={entry.id}>
                          <TableCell className="text-center text-xs text-muted-foreground tabular-nums">
                            {entriesPager.offset + idx + 1}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-foreground">
                            {new Date(entry.transactionDate).toLocaleString('en-GB', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: 'numeric',
                              minute: '2-digit',
                              hour12: true,
                            })}
                          </TableCell>
                          {!isRangeMode && (
                            <TableCell className="font-medium">
                              {entry.itemName}{' '}
                              <span className="text-xs text-muted-foreground">
                                ({entry.brandName})
                              </span>
                            </TableCell>
                          )}
                          <TableCell className="font-mono text-xs">
                            {entry.batchNumber ? (
                              <div>
                                <div>{entry.batchNumber}</div>
                                {entry.expiryDate && (
                                  <div className="text-[11px] text-muted-foreground">
                                    Exp: {entry.expiryDate}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              tone={
                                entry.inOutType === 'GRN'
                                  ? 'active'
                                  : entry.inOutType === 'EXPIRED_WRITEOFF'
                                    ? 'failed'
                                    : entry.inOutType === 'ADJUSTMENT'
                                      ? 'info'
                                      : 'pending'
                              }
                            >
                              {entry.inOutType === 'GRN'
                                ? 'GRN (In)'
                                : entry.inOutType === 'EXPIRED_WRITEOFF'
                                  ? 'Write-off'
                                  : entry.inOutType === 'ADJUSTMENT'
                                    ? 'Adjustment'
                                    : 'Sell (Out)'}
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                            {entry.referenceNumber}
                          </TableCell>
                          <TableCell className="text-right text-xs font-semibold tabular-nums">
                            {entry.creditQty > 0 ? (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                +{formatQty(entry.creditQty)}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right text-xs font-semibold tabular-nums">
                            {entry.debitQty > 0 ? (
                              <span className="text-destructive">
                                -{formatQty(entry.debitQty)}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right text-xs font-semibold tabular-nums">
                            {formatQty(entry.balanceAfter)}
                            {isRangeMode ? (
                              <span className="ml-1 font-sans font-normal text-muted-foreground">
                                {entry.measurementType.toLowerCase()}
                              </span>
                            ) : null}
                          </TableCell>
                        </TableRow>
                      ))
                    )}

                    {isRangeMode && (
                      <TableRow className="bg-emerald-50/60 hover:bg-emerald-50/60 dark:bg-emerald-950/25 dark:hover:bg-emerald-950/25">
                        <TableCell className="text-center text-xs text-muted-foreground">
                          —
                        </TableCell>
                        <TableCell
                          colSpan={2}
                          className="text-sm font-semibold text-foreground"
                        >
                          Closing Balance ({formatLedgerDateLabel(toDate)})
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">—</TableCell>
                        <TableCell className="text-xs text-muted-foreground">—</TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground">—</TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground">—</TableCell>
                        <TableCell className="text-right text-sm font-bold tabular-nums text-foreground">
                          {formatQty(data.closingBalance!)}
                        </TableCell>
                      </TableRow>
                    )}
                  </>
                )}
              </TableBody>
            </Table>
          </div>
          <div className="border-t border-white/50 bg-white/30 px-6 py-3 dark:border-white/10 dark:bg-white/[0.02]">
            <TablePagination
              variant="compact"
              total={entriesPager.total}
              limit={entriesPager.limit}
              offset={entriesPager.offset}
              onPageChange={entriesPager.setOffset}
              onLimitChange={entriesPager.onLimitChange}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
