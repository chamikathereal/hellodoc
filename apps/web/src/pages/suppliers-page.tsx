import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Mail, MapPin, Phone, Plus, Power, RotateCcw, Search } from 'lucide-react';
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
import { AddSupplierDialog } from '@/features/inventory/components/add-supplier-dialog';
import { useClientPagination } from '@/features/inventory/hooks/use-pagination';
import type { Supplier } from '@/features/inventory/types';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';

export function SuppliersPage({ embedded = false }: { embedded?: boolean }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [addOpen, setAddOpen] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<Supplier | null>(null);
  const [toggling, setToggling] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['inventory-suppliers', search],
    queryFn: () => {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      return api<{ items: Supplier[] }>(`/clinic/inventory/suppliers${qs}`);
    },
  });

  const suppliers = data?.items ?? [];
  const filteredSuppliers = suppliers.filter((s) => {
    if (statusFilter === 'active' && !s.active) return false;
    if (statusFilter === 'inactive' && s.active) return false;
    return true;
  });
  const suppliersPager = useClientPagination(filteredSuppliers);

  const handleToggleActive = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    const action = toggleTarget.active ? 'deactivate' : 'activate';
    try {
      await api(`/clinic/inventory/suppliers/${toggleTarget.id}/${action}`, {
        method: 'POST',
        toast: false,
      });
      notify.success(
        toggleTarget.active
          ? `Supplier "${toggleTarget.name}" deactivated`
          : `Supplier "${toggleTarget.name}" activated`,
      );
      setToggleTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['inventory-suppliers'] });
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : `Failed to ${action} supplier`);
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="space-y-6">
      {!embedded && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Suppliers</h1>
            <p className="text-sm text-muted-foreground">
              Manage medicine &amp; stock suppliers, view purchase history, and track payments.
            </p>
          </div>
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Add Supplier
          </Button>
        </div>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertDescription>
            {error instanceof ApiError ? error.message : 'Failed to load suppliers'}
          </AlertDescription>
        </Alert>
      )}

      <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
        <CardHeader className="flex flex-col gap-3 border-b border-white/60 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
          <CardTitle className="flex items-center gap-2.5 text-base font-semibold">
            <div className={GLASS_ICON_CIRCLE}>
              <Building2 className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            Registered Suppliers
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-9 rounded-full border-white/80 bg-white/75 pl-9 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                placeholder="Search name, mobile, email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as 'all' | 'active' | 'inactive')}
            >
              <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/75 px-3.5 text-xs shadow-2xs backdrop-blur-sm sm:w-36 dark:border-white/15 dark:bg-white/[0.06]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-2xl border-white/80 bg-white/95 backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
              }}
              title="Reset filters"
              className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3.5 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
            {embedded && (
              <Button
                size="sm"
                onClick={() => setAddOpen(true)}
                className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Add Supplier
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Supplier Name</TableHead>
                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Mobile Number</TableHead>
                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Email Address</TableHead>
                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Physical Address</TableHead>
                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">GRNs</TableHead>
                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Total Billed (LKR)</TableHead>
                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Total Paid (LKR)</TableHead>
                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Outstanding (LKR)</TableHead>
                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Status</TableHead>
                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow className="border-white/50 dark:border-white/10">
                  <TableCell colSpan={10} className="h-24 text-center text-muted-foreground">
                    Loading suppliers...
                  </TableCell>
                </TableRow>
              ) : filteredSuppliers.length === 0 ? (
                <TableRow className="border-white/50 dark:border-white/10">
                  <TableCell colSpan={10} className="h-24 text-center text-muted-foreground">
                    {suppliers.length === 0
                      ? 'No suppliers found. Click “Add Supplier” to register one.'
                      : 'No suppliers match your search or status filter.'}
                  </TableCell>
                </TableRow>
              ) : (
                suppliersPager.pagedItems.map((s) => {
                  const outstanding = Math.max(
                    0,
                    Number(s.totalBilled ?? 0) - Number(s.totalPaid ?? 0),
                  );
                  return (
                  <TableRow
                    key={s.id}
                    className={`cursor-pointer border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05] ${
                      !s.active ? 'opacity-65' : ''
                    }`}
                    onClick={() => navigate(`/suppliers/${s.id}`)}
                  >
                    <TableCell className="py-3 font-medium first:pl-6 last:pr-6">{s.name}</TableCell>
                    <TableCell className="py-3 first:pl-6 last:pr-6">
                      <span className="inline-flex items-center gap-1.5 text-sm">
                        <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                        {s.mobileNumber}
                      </span>
                    </TableCell>
                    <TableCell className="py-3 first:pl-6 last:pr-6">
                      {s.email ? (
                        <span className="inline-flex items-center gap-1.5 text-sm">
                          <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                          {s.email}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="py-3 first:pl-6 last:pr-6">
                      {s.physicalAddress ? (
                        <span className="inline-flex items-center gap-1.5 text-sm">
                          <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                          {s.physicalAddress}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="py-3 text-right first:pl-6 last:pr-6">{s.billsCount ?? 0}</TableCell>
                    <TableCell className="py-3 text-right tabular-nums first:pl-6 last:pr-6">
                      {s.totalBilled ?? '0.00'}
                    </TableCell>
                    <TableCell className="py-3 text-right tabular-nums first:pl-6 last:pr-6">
                      {s.totalPaid ?? '0.00'}
                    </TableCell>
                    <TableCell
                      className={`py-3 text-right font-semibold tabular-nums first:pl-6 last:pr-6 ${
                        outstanding > 0 ? 'text-destructive' : 'text-muted-foreground'
                      }`}
                    >
                      {outstanding.toFixed(2)}
                    </TableCell>
                    <TableCell className="py-3 first:pl-6 last:pr-6">
                      <Badge
                        tone={s.active ? 'active' : 'suspended'}
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                      >
                        {s.active ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell
                      className="py-3 text-right first:pl-6 last:pr-6"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        variant="ghost"
                        size="icon"
                        title={s.active ? 'Deactivate' : 'Activate'}
                        aria-label={s.active ? 'Deactivate' : 'Activate'}
                        className={
                          s.active
                            ? 'h-8 w-8 rounded-full text-destructive hover:text-destructive'
                            : 'h-8 w-8 rounded-full text-emerald-600 hover:text-emerald-700'
                        }
                        onClick={() => setToggleTarget(s)}
                      >
                        <Power className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
          <div className="border-t border-white/50 bg-white/30 px-6 py-3 dark:border-white/10 dark:bg-white/[0.02]">
            <TablePagination
              variant="compact"
              total={suppliersPager.total}
              limit={suppliersPager.limit}
              offset={suppliersPager.offset}
              onPageChange={suppliersPager.setOffset}
              onLimitChange={suppliersPager.onLimitChange}
            />
          </div>
        </CardContent>
      </Card>

      <AddSupplierDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ['inventory-suppliers'] });
        }}
      />

      <ConfirmActionDialog
        open={Boolean(toggleTarget)}
        onOpenChange={(open) => {
          if (!open) setToggleTarget(null);
        }}
        title={toggleTarget?.active ? 'Deactivate Supplier' : 'Activate Supplier'}
        description={
          toggleTarget?.active
            ? `Are you sure you want to deactivate "${toggleTarget?.name ?? ''}"?`
            : `Reactivate "${toggleTarget?.name ?? ''}" so it can be selected in new GRNs?`
        }
        confirmLabel={toggleTarget?.active ? 'Deactivate' : 'Activate'}
        tone={toggleTarget?.active ? 'destructive' : 'default'}
        busy={toggling}
        onConfirm={handleToggleActive}
      />
    </div>
  );
}
