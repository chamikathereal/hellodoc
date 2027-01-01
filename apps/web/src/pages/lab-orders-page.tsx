import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, FlaskConical, RotateCcw, Search, Wallet } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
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
import type { LabOrdersResponse } from '@/features/lab/types';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

export function LabOrdersPage() {
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['lab-orders', search, fromDate, toDate],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return api<LabOrdersResponse>(`/clinic/lab/orders${qs}`);
    },
  });

  const orders = data?.items ?? [];
  const pager = useClientPagination(orders);

  const summary = useMemo(() => {
    const totalRevenue = orders.reduce((s, o) => s + Number(o.sellingPrice), 0);
    const totalCost = orders.reduce((s, o) => s + Number(o.totalCost), 0);
    return {
      total: orders.length,
      totalRevenue: totalRevenue.toFixed(2),
      totalCost: totalCost.toFixed(2),
    };
  }, [orders]);

  const hasFilters = Boolean(search.trim() || fromDate || toDate);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl md:text-3xl">
          Lab Orders
        </h1>
        <p className="mt-0.5 hidden text-sm text-muted-foreground sm:block">
          Completed in-house lab tests billed through POS, automatically synced with patient
          history and inventory.
        </p>
      </div>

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
              <FlaskConical className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider opacity-85 sm:text-xs">
                Total Lab Tests
              </p>
              {isLoading && orders.length === 0 ? (
                <Skeleton className="mt-1 h-7 w-14 bg-white/25" />
              ) : (
                <p className="mt-0.5 text-2xl font-bold tracking-tight tabular-nums">
                  {summary.total.toLocaleString()}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] opacity-80">
                Completed POS lab orders
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={LIQUID_GLASS_CARD}>
          <CardContent className="flex items-center gap-3.5 p-4 sm:p-5">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-10 text-emerald-600 dark:text-emerald-400')}>
              <CheckCircle2 className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
                Total Revenue
              </p>
              {isLoading && orders.length === 0 ? (
                <Skeleton className="mt-1 h-7 w-24" />
              ) : (
                <p className="mt-0.5 truncate text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  LKR {summary.totalRevenue}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                Billed across listed orders
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={LIQUID_GLASS_CARD}>
          <CardContent className="flex items-center gap-3.5 p-4 sm:p-5">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-10 text-violet-600 dark:text-violet-400')}>
              <Wallet className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
                Total Test Cost
              </p>
              {isLoading && orders.length === 0 ? (
                <Skeleton className="mt-1 h-7 w-24" />
              ) : (
                <p className="mt-0.5 truncate text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  LKR {summary.totalCost}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                Consumables &amp; extra costs
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertDescription>
            {error instanceof ApiError ? error.message : 'Failed to load lab orders'}
          </AlertDescription>
        </Alert>
      )}

      <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
        <CardHeader className="gap-4 border-b border-white/60 pb-4 dark:border-white/10">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3">
              <div className={GLASS_ICON_CIRCLE}>
                <FlaskConical className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
              </div>
              <div>
                <CardTitle className="text-base font-semibold">Completed Lab Orders</CardTitle>
                <CardDescription className="text-xs">
                  Search by order, patient, or test and filter by date range.
                </CardDescription>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="h-9 rounded-full border-white/80 bg-white/70 pl-9 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                  placeholder="Order, patient, test..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="w-full sm:w-56">
                <DateRangePicker
                  value={{ from: fromDate, to: toDate }}
                  align="end"
                  allowClear
                  placeholder="Filter by date range"
                  triggerClassName="rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                  onChange={(next) => {
                    setFromDate(next.from);
                    setToDate(next.to);
                  }}
                />
              </div>
              {hasFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/65 px-3.5 backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  onClick={() => {
                    setSearch('');
                    setFromDate('');
                    setToDate('');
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
                  <Skeleton className="h-5 w-28 rounded-full" />
                  <Skeleton className="h-5 w-44" />
                  <Skeleton className="h-5 w-24" />
                </div>
              ))}
            </div>
          ) : orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <div className={GLASS_ICON_CIRCLE}>
                <FlaskConical className="size-4 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-foreground">No lab orders recorded yet</p>
              <p className="text-xs text-muted-foreground">
                {hasFilters
                  ? 'Try adjusting your search or date range filter.'
                  : 'Completed POS lab orders will appear here.'}
              </p>
              {hasFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-1 h-8 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-3.5 text-xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  onClick={() => {
                    setSearch('');
                    setFromDate('');
                    setToDate('');
                  }}
                >
                  <RotateCcw className="size-3.5" />
                  Reset filters
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                    <TableHead className="h-10 py-2 pl-6 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Order No.
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Patient
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Lab Test
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Invoice
                    </TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Price (LKR)
                    </TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Cost (LKR)
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Date
                    </TableHead>
                    <TableHead className="h-10 py-2 pr-6 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Status
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pager.pagedItems.map((order) => (
                    <TableRow
                      key={order.id}
                      className="border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                    >
                      <TableCell className="py-2.5 pl-6 text-xs font-medium tabular-nums">{order.orderNumber}</TableCell>
                      <TableCell className="py-2.5">
                        <Link
                          to={`/patients/${order.patientId}`}
                          className="font-medium text-[var(--doctor-accent-text,#2563EB)] hover:underline"
                        >
                          {order.patientName}
                        </Link>
                        <div className="text-[11px] text-muted-foreground tabular-nums">
                          {order.patientNumber}
                        </div>
                      </TableCell>
                      <TableCell className="py-2.5">
                        <div className="font-medium text-foreground">{order.serviceName}</div>
                        <div className="text-[11px] text-muted-foreground tabular-nums">
                          {order.serviceCode}
                        </div>
                      </TableCell>
                      <TableCell className="py-2.5 text-xs tabular-nums">
                        {order.invoiceNumber || '—'}
                      </TableCell>
                      <TableCell className="py-2.5 text-right tabular-nums">
                        {order.sellingPrice}
                      </TableCell>
                      <TableCell className="py-2.5 text-right text-muted-foreground tabular-nums">
                        {order.totalCost}
                      </TableCell>
                      <TableCell className="py-2.5 text-xs text-muted-foreground">
                        {new Date(order.orderedAt).toLocaleString('en-LK', {
                          year: 'numeric',
                          month: 'short',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </TableCell>
                      <TableCell className="py-2.5 pr-6">
                        <Badge tone="active" className="gap-1.5 rounded-full px-2.5 py-0.5 font-medium">
                          <span className="size-1.5 rounded-full bg-emerald-500" />
                          {order.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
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
