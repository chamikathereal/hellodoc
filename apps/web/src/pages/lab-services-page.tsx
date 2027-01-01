import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, FlaskConical, Pencil, Plus, Power, RotateCcw, Search, TrendingUp } from 'lucide-react';
import { TableActionButton } from '@/components/action-buttons';
import { ConfirmActionDialog } from '@/components/confirm-action-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import type { StockItem } from '@/features/inventory/types';
import { LabServiceDetailDialog } from '@/features/lab/components/lab-service-detail-dialog';
import { LabServiceDialog } from '@/features/lab/components/lab-service-dialog';
import type { LabService } from '@/features/lab/types';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';

export function LabServicesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingService, setEditingService] = useState<LabService | null>(null);
  const [viewingService, setViewingService] = useState<LabService | null>(null);
  const [serviceToToggle, setServiceToToggle] = useState<LabService | null>(null);
  const [togglingService, setTogglingService] = useState(false);

  const { data: servicesData, isLoading, error } = useQuery({
    queryKey: ['lab-services', search],
    queryFn: () => {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      return api<{ items: LabService[] }>(`/clinic/lab/services${qs}`);
    },
  });

  const { data: consumablesData } = useQuery({
    queryKey: ['inventory-stock-items', 'LAB_CONSUMABLE', 'activeOnly'],
    queryFn: () =>
      api<{ items: StockItem[] }>(
        '/clinic/inventory/stock-items?category=LAB_CONSUMABLE&activeOnly=true',
      ),
  });

  const services = servicesData?.items ?? [];
  const consumables = consumablesData?.items ?? [];
  const pager = useClientPagination(services);

  const summary = useMemo(() => {
    const activeCount = services.filter((s) => s.active).length;
    const avgSelling =
      services.length > 0
        ? services.reduce((s, i) => s + Number(i.sellingPrice), 0) / services.length
        : 0;
    const avgProfit =
      services.length > 0
        ? services.reduce((s, i) => s + Number(i.estimatedProfit), 0) / services.length
        : 0;
    return {
      total: services.length,
      activeCount,
      inactiveCount: services.length - activeCount,
      avgSelling: avgSelling.toFixed(2),
      avgProfit: avgProfit.toFixed(2),
    };
  }, [services]);

  const handleToggleActive = async () => {
    if (!serviceToToggle) return;
    setTogglingService(true);
    try {
      await api(`/clinic/lab/services/${serviceToToggle.id}`, {
        method: 'PATCH',
        toast: false,
        json: { active: !serviceToToggle.active },
      });
      notify.success(
        serviceToToggle.active
          ? `"${serviceToToggle.name}" deactivated`
          : `"${serviceToToggle.name}" activated`,
      );
      setServiceToToggle(null);
      void queryClient.invalidateQueries({ queryKey: ['lab-services'] });
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Failed to update lab service status');
    } finally {
      setTogglingService(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl md:text-3xl">
            Lab Services Catalog
          </h1>
          <p className="mt-0.5 hidden text-sm text-muted-foreground sm:block">
            Manage in-house lab tests, attach lab consumables, and preview test cost and profit
            margin.
          </p>
        </div>
        <Button
          type="button"
          className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm transition-colors hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
          onClick={() => {
            setEditingService(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="size-4" />
          Add Lab Service
        </Button>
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
              {isLoading && services.length === 0 ? (
                <Skeleton className="mt-1 h-7 w-14 bg-white/25" />
              ) : (
                <p className="mt-0.5 text-2xl font-bold tracking-tight tabular-nums">
                  {summary.total.toLocaleString()}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] opacity-80">
                {summary.activeCount} active · {summary.inactiveCount} inactive
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={LIQUID_GLASS_CARD}>
          <CardContent className="flex items-center gap-3.5 p-4 sm:p-5">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-10 text-violet-600 dark:text-violet-400')}>
              <FlaskConical className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
                Avg. Selling Price
              </p>
              {isLoading && services.length === 0 ? (
                <Skeleton className="mt-1 h-7 w-24" />
              ) : (
                <p className="mt-0.5 truncate text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  LKR {summary.avgSelling}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                Average catalog rate
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={LIQUID_GLASS_CARD}>
          <CardContent className="flex items-center gap-3.5 p-4 sm:p-5">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-10 text-emerald-600 dark:text-emerald-400')}>
              <TrendingUp className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
                Avg. Estimated Profit
              </p>
              {isLoading && services.length === 0 ? (
                <Skeleton className="mt-1 h-7 w-24" />
              ) : (
                <p className="mt-0.5 truncate text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  LKR {summary.avgProfit}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                Selling price minus cost
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertDescription>
            {error instanceof ApiError ? error.message : 'Failed to load lab services'}
          </AlertDescription>
        </Alert>
      )}

      <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
        <CardHeader className="gap-4 border-b border-white/60 pb-4 dark:border-white/10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className={GLASS_ICON_CIRCLE}>
                <FlaskConical className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
              </div>
              <div>
                <CardTitle className="text-base font-semibold">Lab Tests</CardTitle>
                <CardDescription className="text-xs">
                  Search by test code or name to manage pricing and consumables.
                </CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="h-9 rounded-full border-white/80 bg-white/70 pl-9 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                  placeholder="Search code or test name..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              {search ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/65 px-3.5 backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  onClick={() => setSearch('')}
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
                  <Skeleton className="h-6 w-20 rounded-full" />
                </div>
              ))}
            </div>
          ) : services.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <div className={GLASS_ICON_CIRCLE}>
                <FlaskConical className="size-4 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-foreground">No lab services found</p>
              <p className="text-xs text-muted-foreground">
                {search
                  ? 'Try adjusting your search query.'
                  : 'No lab services configured yet. Click "Add Lab Service" to create one.'}
              </p>
              {search ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-1 h-8 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-3.5 text-xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  onClick={() => setSearch('')}
                >
                  <RotateCcw className="size-3.5" />
                  Reset search
                </Button>
              ) : null}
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
                      Test Name
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Consumables
                    </TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Total Cost (LKR)
                    </TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Selling Price (LKR)
                    </TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Est. Profit (LKR)
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Status
                    </TableHead>
                    <TableHead className="h-10 py-2 pr-6 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pager.pagedItems.map((svc) => {
                    const profitNum = Number(svc.estimatedProfit);
                    return (
                      <TableRow
                        key={svc.id}
                        className="border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                      >
                        <TableCell className="py-2.5 pl-6 text-xs font-medium tabular-nums">{svc.serviceCode}</TableCell>
                        <TableCell className="py-2.5 font-medium text-foreground">{svc.name}</TableCell>
                        <TableCell className="py-2.5 text-xs text-muted-foreground">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>
                              {svc.items.length} item{svc.items.length === 1 ? '' : 's'}
                              {svc.additionalCosts.length > 0
                                ? ` · ${svc.additionalCosts.length} extra`
                                : ''}
                            </span>
                            {(svc.unlinkedItemsCount ?? 0) > 0 && (
                              <Badge
                                tone="pending"
                                className="rounded-full px-2 py-0 text-[10px]"
                              >
                                {svc.unlinkedItemsCount} unlinked
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="py-2.5 text-right tabular-nums">
                          {svc.totalServiceCost}
                        </TableCell>
                        <TableCell className="py-2.5 text-right tabular-nums">
                          {svc.sellingPrice}
                        </TableCell>
                        <TableCell
                          className={cn(
                            'py-2.5 text-right font-semibold tabular-nums',
                            profitNum >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-destructive',
                          )}
                        >
                          {svc.estimatedProfit}
                        </TableCell>
                        <TableCell className="py-2.5">
                          <Badge
                            tone={svc.active ? 'active' : 'suspended'}
                            className="gap-1.5 rounded-full px-2.5 py-0.5 font-medium"
                          >
                            <span
                              className={
                                svc.active
                                  ? 'size-1.5 rounded-full bg-emerald-500'
                                  : 'size-1.5 rounded-full bg-slate-400'
                              }
                            />
                            {svc.active ? 'Active' : 'Inactive'}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-2.5 pr-6 text-right">
                          <div className="flex justify-end gap-1.5">
                            <TableActionButton
                              label="View Details"
                              className="rounded-full"
                              onClick={() => setViewingService(svc)}
                            >
                              <Eye className="size-3.5" />
                            </TableActionButton>
                            <TableActionButton
                              label="Edit"
                              className="rounded-full"
                              onClick={() => {
                                setEditingService(svc);
                                setDialogOpen(true);
                              }}
                            >
                              <Pencil className="size-3.5" />
                            </TableActionButton>
                            <TableActionButton
                              label={svc.active ? 'Deactivate' : 'Activate'}
                              tone={svc.active ? 'destructive' : 'success'}
                              className="rounded-full"
                              onClick={() => setServiceToToggle(svc)}
                            >
                              <Power className="size-3.5" />
                            </TableActionButton>
                          </div>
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

      <LabServiceDetailDialog
        service={viewingService}
        onOpenChange={(open) => {
          if (!open) setViewingService(null);
        }}
        onEdit={(svc) => {
          setEditingService(svc);
          setDialogOpen(true);
        }}
      />

      <LabServiceDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        consumables={consumables}
        service={editingService}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ['lab-services'] });
        }}
      />

      <ConfirmActionDialog
        open={Boolean(serviceToToggle)}
        onOpenChange={(open) => {
          if (!open) setServiceToToggle(null);
        }}
        title={serviceToToggle?.active ? 'Deactivate Lab Service' : 'Activate Lab Service'}
        description={
          serviceToToggle?.active
            ? `Are you sure you want to deactivate "${serviceToToggle?.name ?? ''}"?`
            : `Reactivate "${serviceToToggle?.name ?? ''}" so it can be billed and ordered again?`
        }
        confirmLabel={serviceToToggle?.active ? 'Deactivate' : 'Activate'}
        tone={serviceToToggle?.active ? 'destructive' : 'default'}
        busy={togglingService}
        onConfirm={handleToggleActive}
      />
    </div>
  );
}
