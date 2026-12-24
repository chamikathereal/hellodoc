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
import { useClientPagination } from '@/features/inventory/hooks/use-pagination';
import type { StockBatch, StockItemBatchesResponse } from '@/features/inventory/types';
import { api, ApiError } from '@/lib/api';
import { useClinicAuth } from '@/lib/auth';
import { notify } from '@/lib/notify';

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
    if (status === 'EXPIRED') return <Badge tone="failed">Expired</Badge>;
    if (status === 'DEPLETED') return <Badge tone="suspended">Depleted</Badge>;
    if (status === 'INACTIVE') return <Badge tone="pending">Inactive</Badge>;
    return <Badge tone="active">Active</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="mt-0.5 shrink-0"
            onClick={() => navigate('/inventory/stock-master')}
            aria-label="Back to Stock Master"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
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
        <Alert variant="destructive">
          <AlertDescription>
            {error instanceof ApiError ? error.message : 'Failed to load stock item batches'}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <Layers className="h-4 w-4 text-muted-foreground" />
            Batch History &amp; Stock ({filteredBatches.length})
          </CardTitle>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-8"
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
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="ACTIVE">Active Only</SelectItem>
                <SelectItem value="INACTIVE">Inactive Only</SelectItem>
                <SelectItem value="EXPIRED">Expired Only</SelectItem>
                <SelectItem value="DEPLETED">Depleted Only</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Batch No</TableHead>
                <TableHead>Mfg Date</TableHead>
                <TableHead>Expiry Date</TableHead>
                <TableHead>GRN</TableHead>
                <TableHead className="text-right">Initial</TableHead>
                <TableHead className="text-right">Remaining</TableHead>
                <TableHead className="text-right">Buying (LKR)</TableHead>
                <TableHead className="text-right">Selling (LKR)</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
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
                  <TableRow key={batch.id}>
                    <TableCell className="font-mono text-xs font-medium">
                      {batch.batchNumber}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {batch.manufactureDate ?? '—'}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {batch.expiryDate ?? 'No Expiry'}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {batch.grnNumber ?? 'Opening'}
                    </TableCell>
                    <TableCell className="text-right font-mono">{batch.initialQty}</TableCell>
                    <TableCell className="text-right font-mono font-semibold">
                      {batch.remainingQty}
                    </TableCell>
                    <TableCell className="text-right font-mono">{batch.buyingPrice}</TableCell>
                    <TableCell className="text-right font-mono">{batch.sellingPrice}</TableCell>
                    <TableCell>{renderStatusBadge(batch.status)}</TableCell>
                    <TableCell className="text-right">
                      {isManager && batch.remainingQty > 0 ? (
                        batch.status === 'EXPIRED' ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            className="h-7 px-2 text-xs"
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
                            className="h-7 px-2 text-xs"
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

          {batchesPager.total > 10 && (
            <div className="mt-4 border-t border-border/70 pt-3">
              <TablePagination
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
