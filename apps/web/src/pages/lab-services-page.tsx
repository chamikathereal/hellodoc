import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, FlaskConical, Pencil, Plus, Power, Search, TrendingUp } from 'lucide-react';
import { ConfirmActionDialog } from '@/components/confirm-action-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Lab Services Catalog</h1>
          <p className="text-sm text-muted-foreground">
            Manage in-house lab tests, attach lab consumables, and preview test cost and profit
            margin.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingService(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          Add Lab Service
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="shadow-none border-sky-500/25 bg-linear-to-br from-sky-500/10 via-card to-card">
          <CardContent className="flex items-center gap-3.5 p-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <FlaskConical className="size-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Total Lab Tests</p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums">{summary.total}</p>
              <p className="text-[11px] text-muted-foreground">
                {summary.activeCount} active · {summary.inactiveCount} inactive
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-none border-violet-500/25 bg-linear-to-br from-violet-500/10 via-card to-card">
          <CardContent className="flex items-center gap-3.5 p-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <FlaskConical className="size-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Avg. Selling Price</p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums">LKR {summary.avgSelling}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-none border-emerald-500/25 bg-linear-to-br from-emerald-500/10 via-card to-card">
          <CardContent className="flex items-center gap-3.5 p-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <TrendingUp className="size-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Avg. Estimated Profit</p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums">LKR {summary.avgProfit}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>
            {error instanceof ApiError ? error.message : 'Failed to load lab services'}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <FlaskConical className="h-4 w-4 text-muted-foreground" />
            Lab Tests
          </CardTitle>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Search code or test name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Test Name</TableHead>
                <TableHead>Consumables</TableHead>
                <TableHead className="text-right">Total Cost (LKR)</TableHead>
                <TableHead className="text-right">Selling Price (LKR)</TableHead>
                <TableHead className="text-right">Est. Profit (LKR)</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                    Loading lab services...
                  </TableCell>
                </TableRow>
              ) : services.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                    No lab services configured yet. Click &quot;Add Lab Service&quot; to create
                    one.
                  </TableCell>
                </TableRow>
              ) : (
                pager.pagedItems.map((svc) => {
                  const profitNum = Number(svc.estimatedProfit);
                  return (
                    <TableRow key={svc.id}>
                      <TableCell className="font-mono text-xs">{svc.serviceCode}</TableCell>
                      <TableCell className="font-medium">{svc.name}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {svc.items.length} item{svc.items.length === 1 ? '' : 's'}
                        {svc.additionalCosts.length > 0
                          ? ` · ${svc.additionalCosts.length} extra`
                          : ''}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {svc.totalServiceCost}
                      </TableCell>
                      <TableCell className="text-right font-mono">{svc.sellingPrice}</TableCell>
                      <TableCell
                        className={cn(
                          'text-right font-mono font-semibold',
                          profitNum >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-destructive',
                        )}
                      >
                        {svc.estimatedProfit}
                      </TableCell>
                      <TableCell>
                        <Badge tone={svc.active ? 'active' : 'suspended'}>
                          {svc.active ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            title="View Details"
                            aria-label="View Details"
                            onClick={() => setViewingService(svc)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            title="Edit"
                            onClick={() => {
                              setEditingService(svc);
                              setDialogOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className={
                              svc.active
                                ? 'h-8 w-8 text-destructive hover:text-destructive'
                                : 'h-8 w-8 text-emerald-600 hover:text-emerald-700'
                            }
                            title={svc.active ? 'Deactivate' : 'Activate'}
                            aria-label={svc.active ? 'Deactivate' : 'Activate'}
                            onClick={() => setServiceToToggle(svc)}
                          >
                            <Power className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>

          <div className="mt-4 border-t border-border/70 pt-3">
            <TablePagination
              total={pager.total}
              limit={pager.limit}
              offset={pager.offset}
              onPageChange={pager.setOffset}
              onLimitChange={pager.onLimitChange}
            />
          </div>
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
