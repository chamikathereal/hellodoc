import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Layers, Power, Search, Trash2 } from 'lucide-react';
import { ConfirmActionDialog } from '@/components/confirm-action-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import type { StockBatch, StockItemBatchesResponse } from '@/features/inventory/types';
import { api, ApiError } from '@/lib/api';
import { useClinicAuth } from '@/lib/auth';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';

export function StockItemBatchesPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useClinicAuth();
  const isManager = user?.role === 'clinic_manager';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | StockBatch['status']>('ALL');
  const [batchToWriteOff, setBatchToWriteOff] = useState<StockBatch | null>(null);
  const [writingOff, setWritingOff] = useState(false);
  const [togglingBatchId, setTogglingBatchId] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['inventory-stock-item-batches', id],
    enabled: Boolean(id),
    queryFn: () => api<StockItemBatchesResponse>(`/clinic/inventory/stock-items/${id}/batches`),
  });

  const filteredBatches = useMemo(() => {
    const items = data?.items ?? [];
    const q = search.trim().toLowerCase();
    return items.filter((batch) => {
      if (statusFilter !== 'ALL' && batch.status !== statusFilter) return false;
      if (!q) return true;
      return (
        batch.batchNumber.toLowerCase().includes(q) ||
        (batch.grnNumber ?? 'opening').toLowerCase().includes(q) ||
        (batch.expiryDate ?? '').toLowerCase().includes(q)
      );
    });
  }, [data?.items, search, statusFilter]);

  const batchesPager = useClientPagination(filteredBatches, 10);

  const handleWriteOff = async () => {
    if (!batchToWriteOff) return;
    setWritingOff(true);
    try {
      await api(`/clinic/inventory/batches/${batchToWriteOff.id}/write-off`, {
        method: 'POST',
        toast: false,
        json: {
          reason:
            batchToWriteOff.status === 'EXPIRED' ? 'Expired stock write-off' : 'Manual write-off',
        },
      });
      notify.success(`Batch ${batchToWriteOff.batchNumber} written off`);
      setBatchToWriteOff(null);
      void queryClient.invalidateQueries({ queryKey: ['inventory-stock-item-batches'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-stock-items'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-expiry-alerts'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-stock-ledger'] });
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Failed to write off batch');
    } finally {
      setWritingOff(false);
    }
  };

  const handleToggleBatchActive = async (batch: StockBatch) => {
    const nextActive = batch.status === 'INACTIVE';
    setTogglingBatchId(batch.id);
    try {
      await api(`/clinic/inventory/batches/${batch.id}/${nextActive ? 'activate' : 'deactivate'}`, {
        method: 'POST',
        toast: false,
      });
      notify.success(
        `Batch ${batch.batchNumber} ${nextActive ? 'activated' : 'deactivated'}`,
      );
      void queryClient.invalidateQueries({ queryKey: ['inventory-stock-item-batches'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-stock-items'] });
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Failed to update batch status');
    } finally {
      setTogglingBatchId(null);
    }
  };

  const renderStatusBadge = (status: StockBatch['status']) => {
    if (status === 'EXPIRED') return <Badge tone="failed" className="rounded-full">Expired</Badge>;
    if (status === 'DEPLETED') return <Badge tone="suspended" className="rounded-full">Depleted</Badge>;
    if (status === 'INACTIVE') return <Badge tone="pending" className="rounded-full">Inactive</Badge>;
    return <Badge tone="active" className="rounded-full">Active</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="mt-0.5 size-9 shrink-0 cursor-pointer rounded-full border-white/80 bg-white/75 shadow-2xs backdrop-blur-sm hover:bg-accent dark:border-white/15 dark:bg-white/[0.06]"
            onClick={() => navigate('/inventory/stock-master')}
            aria-label="Back to Stock Master"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {data ? `${data.stockItem.name} — Batches` : 'Stock Item Batches'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {data
                ? `${data.stockItem.brandName} · Total Stock: ${data.stockItem.currentStock} ${data.stockItem.measurementType} · Ordered by FEFO (earliest expiry first)`
                : 'Loading batch inventory...'}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertDescription>
            {error instanceof ApiError ? error.message : 'Failed to load stock item batches'}
          </AlertDescription>
        </Alert>
      )}

      <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
        <CardHeader className="flex flex-col gap-3 border-b border-white/60 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-9 text-[var(--doctor-accent-text,#2563EB)]')}>
              <Layers className="h-4 w-4" />
            </div>
            <CardTitle className="text-base font-semibold">
              Batch History &amp; Stock ({filteredBatches.length})
            </CardTitle>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-9 rounded-full border-white/80 bg-white/75 pl-9 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
                placeholder="Search batch no, GRN, or expiry..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  batchesPager.setOffset(0);
                }}
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v as 'ALL' | StockBatch['status']);
                batchesPager.setOffset(0);
              }}
            >
              <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/75 px-4 text-xs shadow-2xs sm:w-44 dark:border-white/15 dark:bg-white/[0.06]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-2xl border-white/80 bg-white/95 backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="ACTIVE">Active Only</SelectItem>
                <SelectItem value="INACTIVE">Inactive Only</SelectItem>
                <SelectItem value="EXPIRED">Expired Only</SelectItem>
                <SelectItem value="DEPLETED">Depleted Only</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                <TableHead className="h-10 py-2 pl-6 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Batch No</TableHead>
                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Mfg Date</TableHead>
                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Expiry Date</TableHead>
                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">GRN</TableHead>
                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Initial</TableHead>
                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Remaining</TableHead>
                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Buying (LKR)</TableHead>
                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Selling (LKR)</TableHead>
                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Status</TableHead>
                <TableHead className="h-10 py-2 pr-6 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading || !data ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-24 text-center text-muted-foreground">
                    Loading batches...
                  </TableCell>
                </TableRow>
              ) : filteredBatches.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-24 text-center text-muted-foreground">
                    {data.items.length === 0
                      ? 'No batches recorded for this item yet.'
                      : 'No batches match your search or status filter.'}
                  </TableCell>
                </TableRow>
              ) : (
                batchesPager.pagedItems.map((batch) => (
                  <TableRow
                    key={batch.id}
                    className="border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                  >
                    <TableCell className="py-3 pl-6 text-xs font-medium tabular-nums">
                      {batch.batchNumber}
                    </TableCell>
                    <TableCell className="py-3 text-xs tabular-nums">
                      {batch.manufactureDate ?? '—'}
                    </TableCell>
                    <TableCell className="py-3 text-xs tabular-nums">
                      {batch.expiryDate ?? 'No Expiry'}
                    </TableCell>
                    <TableCell className="py-3 text-xs text-muted-foreground tabular-nums">
                      {batch.grnNumber ?? 'Opening'}
                    </TableCell>
                    <TableCell className="py-3 text-right tabular-nums">{batch.initialQty}</TableCell>
                    <TableCell className="py-3 text-right font-semibold tabular-nums">
                      {batch.remainingQty}
                    </TableCell>
                    <TableCell className="py-3 text-right tabular-nums">{batch.buyingPrice}</TableCell>
                    <TableCell className="py-3 text-right tabular-nums">{batch.sellingPrice}</TableCell>
                    <TableCell className="py-3">{renderStatusBadge(batch.status)}</TableCell>
                    <TableCell className="py-3 pr-6 text-right">
                      {isManager && batch.remainingQty > 0 ? (
                        batch.status === 'EXPIRED' ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            className="h-7 cursor-pointer rounded-full px-3 text-xs"
                            onClick={() => setBatchToWriteOff(batch)}
                          >
                            <Trash2 className="mr-1 h-3 w-3" />
                            Write Off
                          </Button>
                        ) : batch.status === 'ACTIVE' || batch.status === 'INACTIVE' ? (
                          <Button
                            type="button"
                            size="sm"
                            variant={batch.status === 'INACTIVE' ? 'default' : 'outline'}
                            className={
                              batch.status === 'INACTIVE'
                                ? 'h-7 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-3 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-2xs hover:bg-[var(--doctor-accent-hover,#1D4ED8)]'
                                : 'h-7 cursor-pointer rounded-full border-white/80 bg-white/75 px-3 text-xs shadow-2xs hover:bg-accent dark:border-white/15 dark:bg-white/[0.06]'
                            }
                            disabled={togglingBatchId === batch.id}
                            onClick={() => void handleToggleBatchActive(batch)}
                          >
                            <Power className="mr-1 h-3 w-3" />
                            {batch.status === 'INACTIVE' ? 'Activate' : 'Deactivate'}
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {batchesPager.total > 0 && (
            <div className="border-t border-white/50 bg-white/30 px-6 py-3 dark:border-white/10 dark:bg-white/[0.02]">
              <TablePagination
                variant="compact"
                total={batchesPager.total}
                limit={batchesPager.limit}
                offset={batchesPager.offset}
                onPageChange={batchesPager.setOffset}
                onLimitChange={batchesPager.onLimitChange}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmActionDialog
        open={Boolean(batchToWriteOff)}
        onOpenChange={(open) => {
          if (!open) setBatchToWriteOff(null);
        }}
        title="Write Off Expired Batch"
        description={
          batchToWriteOff
            ? `Write off ${batchToWriteOff.remainingQty} expired units from batch "${batchToWriteOff.batchNumber}"?`
            : ''
        }
        confirmLabel="Write Off Stock"
        tone="destructive"
        busy={writingOff}
        onConfirm={handleWriteOff}
      />
    </div>
  );
}
