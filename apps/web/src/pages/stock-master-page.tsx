import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Boxes, CalendarClock, Layers, Pencil, Plus, Power, Search, Tag, Trash2, Wallet } from 'lucide-react';
import { cn, formatCompactMoney } from '@/lib/utils';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AddBrandDialog } from '@/features/inventory/components/add-brand-dialog';
import { AddStockItemDialog } from '@/features/inventory/components/add-stock-item-dialog';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { useClientPagination } from '@/features/inventory/hooks/use-pagination';
import {
  STOCK_ITEM_CATEGORIES,
  type ExpiryAlertItem,
  type ExpiryAlertsResponse,
  type StockBrand,
  type StockItem,
  type StockItemCategory,
} from '@/features/inventory/types';
import { api, ApiError } from '@/lib/api';
import { useClinicAuth } from '@/lib/auth';
import { notify } from '@/lib/notify';

function daysUntilDate(dateStr: string): number {
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = dateStr.split('-').map(Number);
  const targetUtc = Date.UTC(y, m - 1, d);
  return Math.round((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

export function StockMasterPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useClinicAuth();
  const isManager = user?.role === 'clinic_manager';
  const [activeTab, setActiveTab] = useState<'items' | 'expiry' | 'brands'>('items');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | StockItemCategory>('all');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [expiryFilter, setExpiryFilter] = useState<'all' | 'expired' | '30' | '60' | '90'>('all');
  const [brandSearch, setBrandSearch] = useState('');
  const [brandStatusFilter, setBrandStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [addBrandOpen, setAddBrandOpen] = useState(false);
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<StockItem | null>(null);
  const [alertToWriteOff, setAlertToWriteOff] = useState<ExpiryAlertItem | null>(null);
  const [writingOffAlert, setWritingOffAlert] = useState(false);
  const [brandToDelete, setBrandToDelete] = useState<StockBrand | null>(null);
  const [deletingBrand, setDeletingBrand] = useState(false);
  const [brandToToggle, setBrandToToggle] = useState<StockBrand | null>(null);
  const [togglingBrand, setTogglingBrand] = useState(false);

  const { data: brandsData } = useQuery({
    queryKey: ['inventory-brands'],
    queryFn: () => api<{ items: StockBrand[] }>('/clinic/inventory/brands'),
  });

  const { data: allItemsData } = useQuery({
    queryKey: ['inventory-stock-items', ''],
    queryFn: () => api<{ items: StockItem[] }>('/clinic/inventory/stock-items'),
  });

  const { data: itemsData, isLoading, error } = useQuery({
    queryKey: ['inventory-stock-items', search, categoryFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (categoryFilter !== 'all') params.set('category', categoryFilter);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return api<{ items: StockItem[] }>(`/clinic/inventory/stock-items${qs}`);
    },
  });

  const { data: expiryData, isLoading: expiryLoading } = useQuery({
    queryKey: ['inventory-expiry-alerts'],
    queryFn: () => api<ExpiryAlertsResponse>('/clinic/inventory/expiry-alerts?days=90'),
  });

  const brands = brandsData?.items ?? [];
  const items = itemsData?.items ?? [];
  const allItems = allItemsData?.items ?? items;

  const summary = useMemo(() => {
    const activeItems = allItems.filter((i) => i.active).length;
    const inactiveItems = allItems.length - activeItems;
    const outOfStock = allItems.filter((i) => i.active && (i.sellableStock ?? i.currentStock) <= 0).length;
    const lowStock = allItems.filter((i) => i.active && i.isLowStock).length;
    const inStock = allItems.filter((i) => i.active && (i.sellableStock ?? i.currentStock) > 0).length;
    const activeBrands = brands.filter((b) => b.active).length;
    const inactiveBrands = brands.length - activeBrands;
    const buyingValue = allItems.reduce(
      (sum, i) => sum + Number(i.buyingPrice || 0) * Number(i.currentStock || 0),
      0,
    );
    const sellingValue = allItems.reduce(
      (sum, i) => sum + Number(i.sellingPrice || 0) * Number(i.currentStock || 0),
      0,
    );
    return {
      totalItems: allItems.length,
      activeItems,
      inactiveItems,
      outOfStock,
      lowStock,
      inStock,
      totalBrands: brands.length,
      activeBrands,
      inactiveBrands,
      buyingValueRaw: buyingValue,
      sellingValueRaw: sellingValue,
      buyingValue: buyingValue.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      sellingValue: sellingValue.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
    };
  }, [allItems, brands]);

  const filteredBrands = brands.filter((brand) => {
    if (brandStatusFilter === 'active' && !brand.active) return false;
    if (brandStatusFilter === 'inactive' && brand.active) return false;
    const q = brandSearch.trim().toLowerCase();
    if (q && !brand.name.toLowerCase().includes(q)) return false;
    return true;
  });

  const displayedItems = useMemo(
    () => (lowStockOnly ? items.filter((i) => i.isLowStock) : items),
    [items, lowStockOnly],
  );

  const itemsPager = useClientPagination(displayedItems);
  const brandsPager = useClientPagination(filteredBrands);

  const filteredExpiryAlerts = useMemo(() => {
    if (!expiryData) return [];
    if (expiryFilter === 'expired') return expiryData.expired;
    if (expiryFilter === '30') return expiryData.buckets.within30Days;
    if (expiryFilter === '60') return expiryData.buckets.within60Days;
    if (expiryFilter === '90') return expiryData.buckets.within90Days;
    return [...expiryData.expired, ...expiryData.expiringSoon];
  }, [expiryData, expiryFilter]);

  const expiryPager = useClientPagination(filteredExpiryAlerts);

  const handleWriteOffAlert = async () => {
    if (!alertToWriteOff) return;
    setWritingOffAlert(true);
    try {
      await api(`/clinic/inventory/batches/${alertToWriteOff.id}/write-off`, {
        method: 'POST',
        toast: false,
        json: { reason: 'Expired stock write-off' },
      });
      notify.success(`Batch ${alertToWriteOff.batchNumber} written off`);
      setAlertToWriteOff(null);
      void queryClient.invalidateQueries({ queryKey: ['inventory-expiry-alerts'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-stock-items'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-stock-item-batches'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-stock-ledger'] });
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Failed to write off batch');
    } finally {
      setWritingOffAlert(false);
    }
  };

  const handleDeleteBrand = async () => {
    if (!brandToDelete) return;
    setDeletingBrand(true);
    try {
      await api(`/clinic/inventory/brands/${brandToDelete.id}`, {
        method: 'DELETE',
        toast: false,
      });
      notify.success(`Brand "${brandToDelete.name}" deleted`);
      setBrandToDelete(null);
      void queryClient.invalidateQueries({ queryKey: ['inventory-brands'] });
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Failed to delete brand');
    } finally {
      setDeletingBrand(false);
    }
  };

  const handleToggleBrandActive = async () => {
    if (!brandToToggle) return;
    setTogglingBrand(true);
    try {
      const action = brandToToggle.active ? 'deactivate' : 'activate';
      await api(`/clinic/inventory/brands/${brandToToggle.id}/${action}`, {
        method: 'POST',
        toast: false,
      });
      notify.success(
        brandToToggle.active
          ? `Brand "${brandToToggle.name}" deactivated`
          : `Brand "${brandToToggle.name}" activated`,
      );
      setBrandToToggle(null);
      void queryClient.invalidateQueries({ queryKey: ['inventory-brands'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-stock-items'] });
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Failed to update brand status');
    } finally {
      setTogglingBrand(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className={cn(GLASS_ICON_CIRCLE, 'size-10')}>
            <Boxes className="size-5 text-[var(--doctor-accent-text,#2563EB)]" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Stock Master Manager</h1>
            <p className="text-xs text-muted-foreground">
              Register brands and stock items. Initial stock starts at 0 and increases via GRNs.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => setAddBrandOpen(true)}
            className="h-9 cursor-pointer rounded-full border-white/80 bg-white/75 px-4 text-xs font-semibold shadow-2xs backdrop-blur-sm hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
          >
            <Tag className="mr-1.5 h-3.5 w-3.5" />
            Add Brand
          </Button>
          <Button
            onClick={() => {
              setEditingItem(null);
              setAddItemOpen(true);
            }}
            className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Add Stock Item
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div
          className="rounded-3xl border p-5 ring-1 ring-white/35 backdrop-blur-xl transition-all duration-200"
          style={{
            background: 'var(--doctor-hero-soft-bg)',
            borderColor: 'var(--doctor-hero-soft-border)',
            boxShadow: 'var(--doctor-hero-soft-shadow)',
            color: 'var(--doctor-hero-fg, #FFFFFF)',
          }}
        >
          <div className="flex items-center gap-3.5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm">
              <Boxes className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold tracking-wider uppercase opacity-85">Total Stock Items</p>
              <p className="mt-0.5 text-2xl font-bold tracking-tight tabular-nums">
                {summary.totalItems.toLocaleString()}
              </p>
              <p className="mt-0.5 truncate text-[11px] opacity-80">
                {summary.activeItems} active · {summary.inactiveItems} inactive
              </p>
            </div>
          </div>
        </div>

        <Card
          className={cn(
            LIQUID_GLASS_CARD,
            'p-5',
            summary.outOfStock > 0 || summary.lowStock > 0
              ? 'border-amber-200/80 bg-amber-50/70 dark:border-amber-500/25 dark:bg-amber-950/25'
              : 'border-emerald-200/75 bg-emerald-50/65 dark:border-emerald-500/20 dark:bg-emerald-950/25',
          )}
        >
          <div className="flex items-center gap-3.5">
            <div
              className={cn(
                GLASS_ICON_CIRCLE,
                'size-10',
                summary.outOfStock > 0 || summary.lowStock > 0
                  ? 'border-amber-200/80 bg-amber-500/15 text-amber-700 dark:border-amber-400/25 dark:bg-amber-500/20 dark:text-amber-300'
                  : 'border-emerald-200/80 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/20 dark:text-emerald-300',
              )}
            >
              <AlertTriangle className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Stock Availability</p>
              <p className="mt-0.5 text-2xl font-bold tracking-tight text-foreground tabular-nums">
                {summary.inStock.toLocaleString()}
              </p>
              <p
                className={cn(
                  'mt-0.5 truncate text-[11px]',
                  summary.outOfStock > 0 || summary.lowStock > 0
                    ? 'font-medium text-amber-700 dark:text-amber-400'
                    : 'text-muted-foreground',
                )}
              >
                {summary.lowStock} low stock · {summary.outOfStock} out of stock
              </p>
            </div>
          </div>
        </Card>

        <Card className={cn(LIQUID_GLASS_CARD, 'border-purple-200/75 bg-purple-50/60 p-5 dark:border-purple-500/20 dark:bg-purple-950/25')}>
          <div className="flex items-center gap-3.5">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-10 border-purple-200/80 bg-purple-500/15 text-purple-700 dark:border-purple-400/25 dark:bg-purple-500/20 dark:text-purple-300')}>
              <Tag className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold tracking-wider text-purple-700/80 uppercase dark:text-purple-300/80">Registered Brands</p>
              <p className="mt-0.5 text-2xl font-bold tracking-tight text-foreground tabular-nums">
                {summary.totalBrands.toLocaleString()}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {summary.activeBrands} active · {summary.inactiveBrands} inactive
              </p>
            </div>
          </div>
        </Card>

        <Card className={cn(LIQUID_GLASS_CARD, 'border-emerald-200/75 bg-emerald-50/65 p-5 dark:border-emerald-500/20 dark:bg-emerald-950/25')}>
          <div className="flex items-center gap-3.5">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-10 border-emerald-200/80 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/20 dark:text-emerald-300')}>
              <Wallet className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold tracking-wider text-emerald-700/80 uppercase dark:text-emerald-300/80">Inventory Value</p>
              <p
                className="mt-0.5 truncate text-2xl font-bold tracking-tight text-emerald-700 tabular-nums dark:text-emerald-300"
                title={`LKR ${summary.buyingValue}`}
              >
                LKR {formatCompactMoney(summary.buyingValueRaw)}
              </p>
              <p
                className="mt-0.5 truncate text-[11px] text-muted-foreground"
                title={`Selling: LKR ${summary.sellingValue}`}
              >
                Selling: LKR {formatCompactMoney(summary.sellingValueRaw)}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>
            {error instanceof ApiError ? error.message : 'Failed to load stock items'}
          </AlertDescription>
        </Alert>
      )}

      {summary.lowStock > 0 && (
        <Alert className="flex flex-col gap-2 border-amber-500/30 bg-amber-500/5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <AlertDescription>
              <span className="font-semibold">{summary.lowStock} stock item(s)</span> have reached
              or dropped below their reorder level.
            </AlertDescription>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setActiveTab('items');
              setLowStockOnly((prev) => !prev);
            }}
          >
            {lowStockOnly ? 'Show All Items' : 'View Low Stock Items'}
          </Button>
        </Alert>
      )}

      {expiryData && (expiryData.summary.expiredCount > 0 || expiryData.summary.within30DaysCount > 0) && (
        <Alert
          variant={expiryData.summary.expiredCount > 0 ? 'destructive' : 'default'}
          className="flex flex-col gap-2 rounded-3xl border-rose-200/80 bg-white/70 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between dark:border-rose-500/25 dark:bg-slate-900/60"
        >
          <div className="flex items-center gap-2.5">
            <CalendarClock className="h-4 w-4 shrink-0" />
            <AlertDescription className="block">
              {expiryData.summary.expiredCount > 0 && (
                <span className="font-semibold">
                  {expiryData.summary.expiredCount} expired batch(es)
                </span>
              )}
              {expiryData.summary.expiredCount > 0 && expiryData.summary.within30DaysCount > 0 && ' and '}
              {expiryData.summary.within30DaysCount > 0 && (
                <span className="font-semibold">
                  {expiryData.summary.within30DaysCount} batch(es) expiring within 30 days
                </span>
              )}
              {' '}require attention.
            </AlertDescription>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 shrink-0 cursor-pointer self-start rounded-full border-white/80 bg-white/80 px-3.5 text-xs font-semibold shadow-2xs hover:bg-white sm:self-auto dark:border-white/15 dark:bg-white/[0.06]"
            onClick={() => setActiveTab('expiry')}
          >
            View Expiry Alerts
          </Button>
        </Alert>
      )}

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as 'items' | 'expiry' | 'brands')}
        className="space-y-4"
      >
        <TabsList className="flex h-auto flex-wrap justify-start gap-2.5 border-0 bg-transparent p-0">
          <TabsTrigger
            value="items"
            className="h-9 flex-none cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
          >
            <Boxes className="h-3.5 w-3.5" />
            Stock Items
          </TabsTrigger>
          <TabsTrigger
            value="expiry"
            className="h-9 flex-none cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
          >
            <CalendarClock className="h-3.5 w-3.5" />
            Expiry Alerts
            {expiryData && expiryData.summary.totalAlertCount > 0 && (
              <Badge
                tone={expiryData.summary.expiredCount > 0 ? 'failed' : 'pending'}
                className="ml-1 rounded-full px-1.5 py-0 text-[10px]"
              >
                {expiryData.summary.totalAlertCount}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="brands"
            className="h-9 flex-none cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
          >
            <Tag className="h-3.5 w-3.5" />
            Brands
          </TabsTrigger>
        </TabsList>

        <TabsContent value="items">
          <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
            <CardHeader className="flex flex-col gap-3 border-b border-white/60 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
              <CardTitle className="flex items-center gap-2.5 text-base font-semibold">
                <div className={GLASS_ICON_CIRCLE}>
                  <Boxes className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                </div>
                Stock Items
              </CardTitle>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-3 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="h-9 rounded-full border-white/80 bg-white/75 pl-9 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                    placeholder="Search item, brand, unit..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <Select
                  value={categoryFilter}
                  onValueChange={(v) => setCategoryFilter(v as 'all' | StockItemCategory)}
                >
                  <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/75 px-3.5 text-xs shadow-2xs backdrop-blur-sm sm:w-44 dark:border-white/15 dark:bg-white/[0.06]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl border-white/80 bg-white/95 backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                    <SelectItem value="all">All Categories</SelectItem>
                    {STOCK_ITEM_CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant={lowStockOnly ? 'default' : 'outline'}
                  onClick={() => setLowStockOnly((prev) => !prev)}
                  className={cn(
                    'h-9 shrink-0 cursor-pointer rounded-full px-3.5 text-xs font-semibold',
                    lowStockOnly
                      ? 'bg-[var(--doctor-accent,#2563EB)] text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]'
                      : 'border-white/80 bg-white/75 shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]',
                  )}
                >
                  <AlertTriangle className="mr-1.5 h-3.5 w-3.5" />
                  Low Stock ({summary.lowStock})
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                    <TableHead className="h-auto py-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6">Brand</TableHead>
                    <TableHead className="h-auto py-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Category</TableHead>
                    <TableHead className="h-auto py-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Item Name</TableHead>
                    <TableHead className="h-auto w-[96px] py-2.5 text-[11px] leading-tight font-semibold tracking-wider whitespace-normal text-muted-foreground uppercase">
                      Measurement Type
                    </TableHead>
                    <TableHead className="h-auto py-2.5 text-right text-[11px] leading-tight font-semibold tracking-wider whitespace-normal text-muted-foreground uppercase">
                      Buying Price <span className="block text-[10px] font-medium">(LKR)</span>
                    </TableHead>
                    <TableHead className="h-auto py-2.5 text-right text-[11px] leading-tight font-semibold tracking-wider whitespace-normal text-muted-foreground uppercase">
                      Selling Price <span className="block text-[10px] font-medium">(LKR)</span>
                    </TableHead>
                    <TableHead className="h-auto py-2.5 text-[11px] leading-tight font-semibold tracking-wider whitespace-normal text-muted-foreground uppercase">
                      Nearest <span className="block">Expiry</span>
                    </TableHead>
                    <TableHead className="h-auto py-2.5 text-right text-[11px] leading-tight font-semibold tracking-wider whitespace-normal text-muted-foreground uppercase">
                      Stock <span className="block">Amount</span>
                    </TableHead>
                    <TableHead className="h-auto py-2.5 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase last:pr-6">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-24 text-center text-muted-foreground">
                        Loading stock master...
                      </TableCell>
                    </TableRow>
                  ) : displayedItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-24 text-center text-muted-foreground">
                        {lowStockOnly
                          ? 'No items are currently below their reorder level.'
                          : 'No stock items registered yet. Add a brand first, then add stock items.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    itemsPager.pagedItems.map((item) => {
                      const days = item.nearestExpiryDate
                        ? daysUntilDate(item.nearestExpiryDate)
                        : null;
                      return (
                        <TableRow key={item.id}>
                          <TableCell>
                            <Badge tone="info">{item.brandName}</Badge>
                          </TableCell>
                          <TableCell>
                            <Badge tone={item.category === 'LAB_CONSUMABLE' ? 'violet' : 'default'}>
                              {item.category === 'LAB_CONSUMABLE' ? 'Lab Consumable' : 'Medicine'}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-medium">{item.name}</TableCell>
                          <TableCell>{item.measurementType}</TableCell>
                          <TableCell className="text-right tabular-nums">{item.buyingPrice}</TableCell>
                          <TableCell className="text-right tabular-nums">{item.sellingPrice}</TableCell>
                          <TableCell>
                            {item.nearestExpiryDate && days !== null ? (
                              <Badge
                                tone={days < 0 ? 'failed' : days <= 30 ? 'pending' : 'active'}
                              >
                                {days < 0
                                  ? `Expired (${item.nearestExpiryDate})`
                                  : days <= 30
                                    ? `${item.nearestExpiryDate} (${days}d)`
                                    : item.nearestExpiryDate}
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            <div className="flex items-center justify-end gap-1.5">
                              {item.isLowStock && (
                                <Badge tone="pending" className="text-[10px]">
                                  Low
                                </Badge>
                              )}
                              <span>{item.currentStock}</span>
                            </div>
                            {item.sellableStock !== undefined &&
                              item.sellableStock !== item.currentStock && (
                                <div className="text-[11px] font-normal text-amber-600 dark:text-amber-400">
                                  Sellable: {item.sellableStock}
                                </div>
                              )}
                            {(item.reorderLevel ?? 0) > 0 && (
                              <div className="text-[11px] font-normal text-muted-foreground">
                                Reorder ≤ {item.reorderLevel}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                title="View Batches"
                                aria-label="View Batches"
                                onClick={() => navigate(`/inventory/stock-master/${item.id}/batches`)}
                              >
                                <Layers className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                title="Edit"
                                aria-label="Edit"
                                onClick={() => {
                                  setEditingItem(item);
                                  setAddItemOpen(true);
                                }}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                            </div>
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
                  total={itemsPager.total}
                  limit={itemsPager.limit}
                  offset={itemsPager.offset}
                  onPageChange={itemsPager.setOffset}
                  onLimitChange={itemsPager.onLimitChange}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="expiry">
          <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
            <CardHeader className="flex flex-col gap-3 border-b border-white/60 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
              <CardTitle className="flex items-center gap-2.5 text-base font-semibold">
                <div className={GLASS_ICON_CIRCLE}>
                  <CalendarClock className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                </div>
                Expiry Alerts (90-Day Window)
              </CardTitle>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { key: 'all', label: `All (${expiryData?.summary.totalAlertCount ?? 0})` },
                  { key: 'expired', label: `Expired (${expiryData?.summary.expiredCount ?? 0})` },
                  { key: '30', label: `≤ 30 Days (${expiryData?.summary.within30DaysCount ?? 0})` },
                  { key: '60', label: `31–60 Days (${expiryData?.summary.within60DaysCount ?? 0})` },
                  { key: '90', label: `61–90 Days (${expiryData?.summary.within90DaysCount ?? 0})` },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setExpiryFilter(opt.key as typeof expiryFilter)}
                    className={cn(
                      'h-8 cursor-pointer rounded-full border px-3 text-xs font-semibold transition-all',
                      expiryFilter === opt.key
                        ? 'border-[var(--doctor-accent,#2563EB)]/35 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] text-[var(--doctor-accent-text,#2563EB)] shadow-2xs'
                        : 'border-white/80 bg-white/65 text-slate-700 hover:bg-white dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Item</TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Brand</TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Batch No</TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Expiry Date</TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Status</TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Remaining Qty</TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expiryLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                        Loading expiry alerts...
                      </TableCell>
                    </TableRow>
                  ) : filteredExpiryAlerts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                        No batches match this expiry filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    expiryPager.pagedItems.map((alert) => (
                      <TableRow key={alert.id}>
                        <TableCell className="font-medium">
                          {alert.itemName}{' '}
                          <span className="text-xs text-muted-foreground">
                            ({alert.measurementType})
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge tone="info">{alert.brandName}</Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{alert.batchNumber}</TableCell>
                        <TableCell className="font-mono text-xs">{alert.expiryDate}</TableCell>
                        <TableCell>
                          {alert.daysUntilExpiry < 0 ? (
                            <Badge tone="failed">
                              Expired ({Math.abs(alert.daysUntilExpiry)}d ago)
                            </Badge>
                          ) : alert.daysUntilExpiry <= 30 ? (
                            <Badge tone="pending">
                              {alert.daysUntilExpiry === 0
                                ? 'Expires Today'
                                : `${alert.daysUntilExpiry}d left`}
                            </Badge>
                          ) : (
                            <Badge tone="info">{alert.daysUntilExpiry}d left</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {alert.remainingQty}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 cursor-pointer rounded-full border-white/80 bg-white/75 px-3 text-xs font-semibold shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                              onClick={() => navigate(`/inventory/stock-master/${alert.stockItemId}/batches`)}
                            >
                              Batches
                            </Button>
                            {isManager && alert.daysUntilExpiry < 0 && (
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                className="h-7 cursor-pointer rounded-full px-3 text-xs font-semibold"
                                onClick={() => setAlertToWriteOff(alert)}
                              >
                                Write Off
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              <div className="border-t border-white/50 bg-white/30 px-6 py-3 dark:border-white/10 dark:bg-white/[0.02]">
                <TablePagination
                  variant="compact"
                  total={expiryPager.total}
                  limit={expiryPager.limit}
                  offset={expiryPager.offset}
                  onPageChange={expiryPager.setOffset}
                  onLimitChange={expiryPager.onLimitChange}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="brands">
          <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
            <CardHeader className="flex flex-col gap-3 border-b border-white/60 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
              <CardTitle className="flex items-center gap-2.5 text-base font-semibold">
                <div className={GLASS_ICON_CIRCLE}>
                  <Tag className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                </div>
                Registered Brands
              </CardTitle>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute top-1/2 left-3 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="h-9 rounded-full border-white/80 bg-white/75 pl-9 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                    placeholder="Search brand..."
                    value={brandSearch}
                    onChange={(e) => setBrandSearch(e.target.value)}
                  />
                </div>
                <Select
                  value={brandStatusFilter}
                  onValueChange={(v) => setBrandStatusFilter(v as 'all' | 'active' | 'inactive')}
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
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Brand Name</TableHead>
                    <TableHead className="h-10 py-2 text-center text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Linked Stock Items</TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Created Date</TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Status</TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredBrands.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                        {brands.length === 0
                          ? 'No brands registered yet. Click "Add Brand" to register one.'
                          : 'No brands match your search or filter.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    brandsPager.pagedItems.map((brand) => (
                      <TableRow key={brand.id}>
                        <TableCell className="font-medium">{brand.name}</TableCell>
                        <TableCell className="text-center font-mono">{brand.itemsCount ?? 0}</TableCell>
                        <TableCell>
                          {new Date(brand.createdAt).toLocaleDateString('en-LK', {
                            year: 'numeric',
                            month: 'short',
                            day: '2-digit',
                          })}
                        </TableCell>
                        <TableCell>
                          <Badge tone={brand.active ? 'active' : 'suspended'}>
                            {brand.active ? 'Active' : 'Inactive'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className={
                                brand.active
                                  ? 'h-8 w-8 text-destructive hover:text-destructive'
                                  : 'h-8 w-8 text-emerald-600 hover:text-emerald-700'
                              }
                              title={brand.active ? 'Deactivate brand' : 'Activate brand'}
                              aria-label={brand.active ? 'Deactivate brand' : 'Activate brand'}
                              onClick={() => setBrandToToggle(brand)}
                            >
                              <Power className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              disabled={(brand.itemsCount ?? 0) > 0}
                              title={
                                (brand.itemsCount ?? 0) > 0
                                  ? 'Cannot delete a brand with linked stock items'
                                  : 'Delete brand'
                              }
                              aria-label="Delete brand"
                              onClick={() => setBrandToDelete(brand)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              <div className="border-t border-white/50 bg-white/30 px-6 py-3 dark:border-white/10 dark:bg-white/[0.02]">
                <TablePagination
                  variant="compact"
                  total={brandsPager.total}
                  limit={brandsPager.limit}
                  offset={brandsPager.offset}
                  onPageChange={brandsPager.setOffset}
                  onLimitChange={brandsPager.onLimitChange}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <AddBrandDialog
        open={addBrandOpen}
        onOpenChange={setAddBrandOpen}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ['inventory-brands'] });
        }}
      />

      <AddStockItemDialog
        open={addItemOpen}
        onOpenChange={(open) => {
          setAddItemOpen(open);
          if (!open) setEditingItem(null);
        }}
        brands={brands}
        item={editingItem}
        onOpenAddBrand={() => setAddBrandOpen(true)}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ['inventory-stock-items'] });
          void queryClient.invalidateQueries({ queryKey: ['inventory-brands'] });
        }}
      />

      <ConfirmActionDialog
        open={Boolean(brandToDelete)}
        onOpenChange={(open) => {
          if (!open) setBrandToDelete(null);
        }}
        title="Delete Brand"
        description={`Are you sure you want to delete "${brandToDelete?.name ?? ''}"?`}
        confirmLabel="Delete"
        tone="destructive"
        busy={deletingBrand}
        onConfirm={handleDeleteBrand}
      />

      <ConfirmActionDialog
        open={Boolean(brandToToggle)}
        onOpenChange={(open) => {
          if (!open) setBrandToToggle(null);
        }}
        title={brandToToggle?.active ? 'Deactivate Brand' : 'Activate Brand'}
        description={
          brandToToggle?.active
            ? `Are you sure you want to deactivate "${brandToToggle?.name ?? ''}"?`
            : `Reactivate "${brandToToggle?.name ?? ''}" so it can be selected when adding stock items?`
        }
        confirmLabel={brandToToggle?.active ? 'Deactivate' : 'Activate'}
        tone={brandToToggle?.active ? 'destructive' : 'default'}
        busy={togglingBrand}
        onConfirm={handleToggleBrandActive}
      />

      <ConfirmActionDialog
        open={Boolean(alertToWriteOff)}
        onOpenChange={(open) => {
          if (!open) setAlertToWriteOff(null);
        }}
        title="Write Off Expired Batch"
        description={
          alertToWriteOff
            ? `Write off ${alertToWriteOff.remainingQty} ${alertToWriteOff.measurementType} of "${alertToWriteOff.itemName}" (Batch ${alertToWriteOff.batchNumber}, Expired ${alertToWriteOff.expiryDate})?`
            : ''
        }
        confirmLabel="Write Off Stock"
        tone="destructive"
        busy={writingOffAlert}
        onConfirm={handleWriteOffAlert}
      />
    </div>
  );
}
