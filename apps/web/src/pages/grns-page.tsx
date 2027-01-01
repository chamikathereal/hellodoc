import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Plus, RotateCcw, Search } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DateRangePicker } from '@/components/ui/date-range-picker';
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
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { CreateGrnDialog } from '@/features/inventory/components/create-grn-dialog';
import { GrnDetailDialog } from '@/features/inventory/components/grn-detail-dialog';
import { SearchableSelect } from '@/features/inventory/components/searchable-select';
import { useClientPagination } from '@/features/inventory/hooks/use-pagination';
import type { GrnSummary, StockItem, Supplier } from '@/features/inventory/types';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

export function GrnsPage() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedGrnId, setSelectedGrnId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [dateRange, setDateRange] = useState<{ from: string; to: string }>({
    from: '',
    to: '',
  });

  const { data: grnsData, isLoading, error } = useQuery({
    queryKey: ['inventory-grns'],
    queryFn: () => api<{ items: GrnSummary[] }>('/clinic/inventory/grns'),
  });

  const { data: suppliersData } = useQuery({
    queryKey: ['inventory-suppliers', 'active'],
    queryFn: () => api<{ items: Supplier[] }>('/clinic/inventory/suppliers?activeOnly=true'),
  });

  const { data: stockItemsData } = useQuery({
    queryKey: ['inventory-stock-items', ''],
    queryFn: () => api<{ items: StockItem[] }>('/clinic/inventory/stock-items?activeOnly=true'),
  });

  const grns = grnsData?.items ?? [];
  const suppliers = suppliersData?.items ?? [];
  const stockItems = stockItemsData?.items ?? [];

  const grnSuppliers = useMemo(() => {
    const map = new Map<string, string>();
    for (const grn of grns) {
      map.set(grn.supplierId, grn.supplierName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [grns]);

  const filteredGrns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return grns.filter((grn) => {
      if (supplierFilter !== 'all' && grn.supplierId !== supplierFilter) return false;
      if (dateRange.from || dateRange.to) {
        const d = new Date(grn.createdAt);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const iso = `${y}-${m}-${day}`;
        if (dateRange.from && iso < dateRange.from) return false;
        if (dateRange.to && iso > dateRange.to) return false;
      }
      if (
        q &&
        !grn.grnNumber.toLowerCase().includes(q) &&
        !grn.supplierName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [grns, search, supplierFilter, dateRange]);
  const grnsPager = useClientPagination(filteredGrns);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className={cn(GLASS_ICON_CIRCLE, 'size-10')}>
            <ClipboardList className="size-5 text-[var(--doctor-accent-text,#2563EB)]" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">GRN (Good Received Notes)</h1>
            <p className="text-xs text-muted-foreground">
              Record incoming stock from suppliers. Saving a GRN automatically updates Stock Master
              and Stock Ledger.
            </p>
          </div>
        </div>
        <Button
          onClick={() => setCreateOpen(true)}
          className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
        >
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          Create GRN
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>
            {error instanceof ApiError ? error.message : 'Failed to load GRNs'}
          </AlertDescription>
        </Alert>
      )}

      <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
        <CardHeader className="flex flex-col gap-3 border-b border-white/60 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
          <CardTitle className="flex items-center gap-2.5 text-base font-semibold">
            <div className={GLASS_ICON_CIRCLE}>
              <ClipboardList className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            GRN History
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute top-1/2 left-3 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-9 rounded-full border-white/80 bg-white/75 pl-9 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                placeholder="Search GRN no, supplier..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <SearchableSelect
              value={supplierFilter}
              onValueChange={setSupplierFilter}
              options={[
                { value: 'all', label: 'All Suppliers' },
                ...grnSuppliers.map((s) => ({
                  value: s.id,
                  label: s.name,
                })),
              ]}
              placeholder="All Suppliers"
              searchPlaceholder="Search supplier..."
              className="w-full sm:w-52"
              triggerClassName="h-9 rounded-full border-white/80 bg-white/75 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
            />
            <DateRangePicker
              allowClear
              value={dateRange}
              onChange={setDateRange}
              placeholder="Filter by date"
              className="w-full sm:w-56"
              triggerClassName="rounded-full border-white/80 bg-white/75 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
            />
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setSearch('');
                setSupplierFilter('all');
                setDateRange({ from: '', to: '' });
              }}
              title="Reset filters"
              className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3.5 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">GRN No</TableHead>
                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Date</TableHead>
                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Supplier</TableHead>
                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Items</TableHead>
                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Total Amount (LKR)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow className="border-white/50 dark:border-white/10">
                  <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                    Loading GRN history...
                  </TableCell>
                </TableRow>
              ) : filteredGrns.length === 0 ? (
                <TableRow className="border-white/50 dark:border-white/10">
                  <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                    {grns.length === 0
                      ? 'No GRNs recorded yet. Click "Create GRN" to receive stock.'
                      : 'No GRNs match your search or filter.'}
                  </TableCell>
                </TableRow>
              ) : (
                grnsPager.pagedItems.map((grn) => (
                  <TableRow
                    key={grn.id}
                    className="cursor-pointer border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                    onClick={() => setSelectedGrnId(grn.id)}
                  >
                    <TableCell className="py-3 font-mono font-medium first:pl-6 last:pr-6">{grn.grnNumber}</TableCell>
                    <TableCell className="py-3 first:pl-6 last:pr-6">
                      {new Date(grn.createdAt).toLocaleDateString('en-LK', {
                        year: 'numeric',
                        month: 'short',
                        day: '2-digit',
                      })}
                    </TableCell>
                    <TableCell className="py-3 first:pl-6 last:pr-6">{grn.supplierName}</TableCell>
                    <TableCell className="py-3 text-right first:pl-6 last:pr-6">{grn.itemsCount}</TableCell>
                    <TableCell className="py-3 text-right font-semibold tabular-nums first:pl-6 last:pr-6">
                      {grn.totalAmount}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <div className="border-t border-white/50 bg-white/30 px-6 py-3 dark:border-white/10 dark:bg-white/[0.02]">
            <TablePagination
              variant="compact"
              total={grnsPager.total}
              limit={grnsPager.limit}
              offset={grnsPager.offset}
              onPageChange={grnsPager.setOffset}
              onLimitChange={grnsPager.onLimitChange}
            />
          </div>
        </CardContent>
      </Card>

      <CreateGrnDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        suppliers={suppliers}
        stockItems={stockItems}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ['inventory-grns'] });
          void queryClient.invalidateQueries({ queryKey: ['inventory-stock-items'] });
          void queryClient.invalidateQueries({ queryKey: ['inventory-stock-ledger'] });
          void queryClient.invalidateQueries({ queryKey: ['inventory-suppliers'] });
          void queryClient.invalidateQueries({ queryKey: ['inventory-supplier-profile'] });
        }}
      />

      <GrnDetailDialog
        grnId={selectedGrnId}
        onOpenChange={(open) => {
          if (!open) setSelectedGrnId(null);
        }}
      />
    </div>
  );
}
