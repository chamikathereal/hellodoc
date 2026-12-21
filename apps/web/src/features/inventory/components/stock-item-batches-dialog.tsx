import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Trash2 } from 'lucide-react';
import { ConfirmActionDialog } from '@/components/confirm-action-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';
import type { StockBatch, StockItemBatchesResponse } from '../types';

type StockItemBatchesDialogProps = {
  stockItemId: string | null;
  onOpenChange: (open: boolean) => void;
};

export function StockItemBatchesDialog({
  stockItemId,
  onOpenChange,
}: StockItemBatchesDialogProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | StockBatch['status']>('ALL');
  const [batchToWriteOff, setBatchToWriteOff] = useState<StockBatch | null>(null);
  const [writingOff, setWritingOff] = useState(false);

  useEffect(() => {
    setSearch('');
    setStatusFilter('ALL');
  }, [stockItemId]);

  const { data, isLoading } = useQuery({
    queryKey: ['inventory-stock-item-batches', stockItemId],
    enabled: Boolean(stockItemId),
    queryFn: () =>
      api<StockItemBatchesResponse>(`/clinic/inventory/stock-items/${stockItemId}/batches`),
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
        (batch.manufactureDate ?? '').toLowerCase().includes(q) ||
        (batch.expiryDate ?? '').toLowerCase().includes(q)
      );
    });
  }, [data?.items, search, statusFilter]);

  const batchesPager = useClientPagination(filteredBatches, 5);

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

  const renderStatusBadge = (status: StockBatch['status']) => {
    if (status === 'EXPIRED') return <Badge tone="failed">Expired</Badge>;
    if (status === 'DEPLETED') return <Badge tone="suspended">Depleted</Badge>;
    return <Badge tone="active">Active</Badge>;
  };

  return (
    <>
      <Dialog open={Boolean(stockItemId)} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] w-[96vw] max-w-6xl overflow-y-auto sm:max-w-6xl">
          <DialogHeader>
            <DialogTitle>
              {data ? `${data.stockItem.name} — Batches` : 'Stock Item Batches'}
            </DialogTitle>
            <DialogDescription>
              {data
                ? `${data.stockItem.brandName} · Total Stock: ${data.stockItem.currentStock} ${data.stockItem.measurementType} (Ordered by FEFO: earliest expiry first)`
                : 'Loading batch inventory...'}
            </DialogDescription>
          </DialogHeader>

          {isLoading || !data ? (
            <div className="py-8 text-center text-sm text-muted-foreground">Loading batches...</div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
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
                    <SelectItem value="EXPIRED">Expired Only</SelectItem>
                    <SelectItem value="DEPLETED">Depleted Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>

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
                  {filteredBatches.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="h-20 text-center text-muted-foreground">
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
                          {batch.remainingQty > 0 && batch.status === 'EXPIRED' ? (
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
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>

              {batchesPager.total > 5 && (
                <div className="border-t border-border/70 pt-3">
                  <TablePagination
                    total={batchesPager.total}
                    limit={batchesPager.limit}
                    offset={batchesPager.offset}
                    onPageChange={batchesPager.setOffset}
                    onLimitChange={batchesPager.onLimitChange}
                  />
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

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
    </>
  );
}
