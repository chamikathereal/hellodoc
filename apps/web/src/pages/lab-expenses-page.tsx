import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, FlaskConical, RotateCcw, Search, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TablePagination } from '@/components/ui/table-pagination';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { useClientPagination } from '@/features/inventory/hooks/use-pagination';
import type { LabPnlReport } from '@/features/lab/types';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

export function LabExpensesPage() {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const monthStartStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;

  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState(monthStartStr);
  const [toDate, setToDate] = useState(todayStr);

  const { data, isLoading, error } = useQuery({
    queryKey: ['lab-pnl-report', fromDate, toDate],
    queryFn: () => {
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      params.set('includeStaffSalary', 'false');
      return api<LabPnlReport>(`/clinic/lab/reports/pnl?${params.toString()}`);
    },
  });

  const pnl = data?.summary;
  const breakdown = data?.testBreakdown ?? [];

  const filteredBreakdown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return breakdown;
    return breakdown.filter(
      (t) =>
        t.serviceCode.toLowerCase().includes(q) ||
        t.serviceName.toLowerCase().includes(q),
    );
  }, [breakdown, search]);

  const pager = useClientPagination(filteredBreakdown);
  const netProfitNum = Number(pnl?.netProfit ?? 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl md:text-3xl">
          Lab Expenses &amp; Summary
        </h1>
        <p className="mt-0.5 hidden text-sm text-muted-foreground sm:block">
          Auto-calculated test expenses (consumables + additional costs), lab income, and net
          profit from POS lab orders.
        </p>
      </div>

      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertDescription>
            {error instanceof ApiError ? error.message : 'Failed to load lab expenses summary'}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <Card
          className="rounded-3xl border ring-1 ring-white/35 backdrop-blur-xl transition-all duration-200"
          style={{
            background: 'var(--doctor-hero-soft-bg)',
            borderColor: 'var(--doctor-hero-soft-border)',
            boxShadow: 'var(--doctor-hero-soft-shadow)',
            color: 'var(--doctor-hero-fg, #FFFFFF)',
          }}
        >
          <CardContent className="flex items-center gap-3.5 p-4 sm:p-5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 backdrop-blur-md">
              <TrendingUp className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider opacity-85 sm:text-xs">
                Lab Income (Collected)
              </p>
              {isLoading && !pnl ? (
                <Skeleton className="mt-1 h-7 w-24 bg-white/25" />
              ) : (
                <p className="mt-0.5 truncate text-2xl font-bold tracking-tight tabular-nums">
                  LKR {pnl?.collectedIncome ?? '0.00'}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] opacity-80">
                {pnl?.testsCount ?? 0} tests · Billed LKR {pnl?.billedRevenue ?? '0.00'}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={LIQUID_GLASS_CARD}>
          <CardContent className="flex items-center gap-3.5 p-4 sm:p-5">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-10 text-amber-600 dark:text-amber-400')}>
              <TrendingDown className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
                Total Test Expenses
              </p>
              {isLoading && !pnl ? (
                <Skeleton className="mt-1 h-7 w-24" />
              ) : (
                <p className="mt-0.5 truncate text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  LKR {pnl?.autoTestOutcome ?? '0.00'}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                Items {pnl?.autoItemsCost ?? '0.00'} + Extra {pnl?.autoAdditionalCost ?? '0.00'}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={LIQUID_GLASS_CARD}>
          <CardContent className="flex items-center gap-3.5 p-4 sm:p-5">
            <div
              className={cn(
                GLASS_ICON_CIRCLE,
                'size-10',
                netProfitNum >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-destructive',
              )}
            >
              <Wallet className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
                Net Lab Profit
              </p>
              {isLoading && !pnl ? (
                <Skeleton className="mt-1 h-7 w-24" />
              ) : (
                <p
                  className={cn(
                    'mt-0.5 truncate text-2xl font-bold tracking-tight tabular-nums',
                    netProfitNum >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-destructive',
                  )}
                >
                  LKR {pnl?.netProfit ?? '0.00'}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                Lab Income − Test Expenses
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
        <CardHeader className="gap-4 border-b border-white/60 pb-4 dark:border-white/10">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3">
              <div className={GLASS_ICON_CIRCLE}>
                <BarChart3 className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
              </div>
              <div>
                <CardTitle className="text-base font-semibold">
                  Test-wise Expenses &amp; Profit Breakdown
                </CardTitle>
                <CardDescription className="text-xs">
                  Consumable cost, additional cost, revenue, and profit for each lab test billed via
                  POS.
                </CardDescription>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="h-9 rounded-full border-white/80 bg-white/70 pl-9 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                  placeholder="Search code or lab test..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="w-full sm:w-56">
                <DateRangePicker
                  value={{ from: fromDate, to: toDate }}
                  align="end"
                  triggerClassName="rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                  onChange={(next) => {
                    setFromDate(next.from);
                    setToDate(next.to);
                  }}
                />
              </div>
              {search || fromDate !== monthStartStr || toDate !== todayStr ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/65 px-3.5 backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  onClick={() => {
                    setSearch('');
                    setFromDate(monthStartStr);
                    setToDate(todayStr);
                  }}
                >
                  <RotateCcw className="size-3.5 text-muted-foreground" />
                  Reset
                </Button>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex items-center justify-between gap-4">
                  <Skeleton className="h-5 w-24 rounded-full" />
                  <Skeleton className="h-5 w-44" />
                  <Skeleton className="h-5 w-24" />
                </div>
              ))}
            </div>
          ) : filteredBreakdown.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <div className={GLASS_ICON_CIRCLE}>
                <FlaskConical className="size-4 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-foreground">No lab tests found</p>
              <p className="text-xs text-muted-foreground">
                No lab tests found for the selected filter.
              </p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                    <TableHead className="h-10 py-2 pl-6 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Code
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Lab Test
                    </TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Tests Done
                    </TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Items Cost (LKR)
                    </TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Extra Cost (LKR)
                    </TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Total Expense (LKR)
                    </TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Revenue (LKR)
                    </TableHead>
                    <TableHead className="h-10 py-2 pr-6 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Profit (LKR)
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pager.pagedItems.map((t) => {
                    const pNum = Number(t.profit);
                    return (
                      <TableRow
                        key={t.labServiceId}
                        className="border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                      >
                        <TableCell className="py-2.5 pl-6 text-xs font-medium tabular-nums">{t.serviceCode}</TableCell>
                        <TableCell className="py-2.5 font-medium text-foreground">{t.serviceName}</TableCell>
                        <TableCell className="py-2.5 text-right tabular-nums">{t.volume}</TableCell>
                        <TableCell className="py-2.5 text-right text-muted-foreground tabular-nums">
                          {t.itemsCost}
                        </TableCell>
                        <TableCell className="py-2.5 text-right text-muted-foreground tabular-nums">
                          {t.additionalCost}
                        </TableCell>
                        <TableCell className="py-2.5 text-right font-medium tabular-nums">
                          {t.totalCost}
                        </TableCell>
                        <TableCell className="py-2.5 text-right tabular-nums">
                          {t.revenue}
                        </TableCell>
                        <TableCell
                          className={cn(
                            'py-2.5 pr-6 text-right font-semibold tabular-nums',
                            pNum >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-destructive',
                          )}
                        >
                          {t.profit}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              <div className="border-t border-white/50 bg-white/30 px-4 py-3 dark:border-white/10 dark:bg-white/[0.02]">
                <TablePagination
                  variant="compact"
                  total={pager.total}
                  limit={pager.limit}
                  offset={pager.offset}
                  onPageChange={pager.setOffset}
                  onLimitChange={pager.onLimitChange}
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
