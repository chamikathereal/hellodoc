import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  CreditCard,
  FileText,
  Mail,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Wallet,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { AddSupplierDialog } from '@/features/inventory/components/add-supplier-dialog';
import { GrnDetailDialog } from '@/features/inventory/components/grn-detail-dialog';
import { RecordSupplierPaymentDialog } from '@/features/inventory/components/record-supplier-payment-dialog';
import { SearchableSelect } from '@/features/inventory/components/searchable-select';
import { useClientPagination } from '@/features/inventory/hooks/use-pagination';
import { SUPPLIER_PAYMENT_METHODS, type StockBrand, type SupplierProfileResponse } from '@/features/inventory/types';
import { clinicTodayIso } from '@/features/sessions/utils/session-formatters';
import { api, ApiError } from '@/lib/api';
import { cn, formatCompactMoney } from '@/lib/utils';

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-LK', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function toLocalYmd(iso: string) {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
}

function matchesDateRange(iso: string, from: string, to: string) {
  if (!from && !to) return true;
  const ymd = toLocalYmd(iso);
  if (from && ymd < from) return false;
  if (to && ymd > to) return false;
  return true;
}

export function SupplierProfilePage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const today = useMemo(() => clinicTodayIso(), []);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [selectedGrnId, setSelectedGrnId] = useState<string | null>(null);

  // Payment History filters
  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('ALL');
  const [paymentFrom, setPaymentFrom] = useState(today);
  const [paymentTo, setPaymentTo] = useState(today);

  // Purchased Stock Items filters
  const [itemSearch, setItemSearch] = useState('');
  const [itemBrandFilter, setItemBrandFilter] = useState('ALL');
  const [itemFrom, setItemFrom] = useState(today);
  const [itemTo, setItemTo] = useState(today);

  // Bills / GRN Details filters
  const [billSearch, setBillSearch] = useState('');
  const [billFrom, setBillFrom] = useState(today);
  const [billTo, setBillTo] = useState(today);

  const { data, isLoading, error } = useQuery({
    queryKey: ['inventory-supplier-profile', id],
    enabled: Boolean(id),
    queryFn: () => api<SupplierProfileResponse>(`/clinic/inventory/suppliers/${id}`),
  });

  const { data: brandsData } = useQuery({
    queryKey: ['inventory-brands'],
    queryFn: () => api<{ items: StockBrand[] }>('/clinic/inventory/brands'),
  });

  const totals = useMemo(() => {
    const totalBilled = (data?.bills ?? []).reduce(
      (sum, b) => sum + Number(b.totalAmount || 0),
      0,
    );
    const totalPaid = (data?.payments ?? [])
      .filter((p) => p.status !== 'BOUNCED')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    return {
      totalBilled: totalBilled.toFixed(2),
      totalPaid: totalPaid.toFixed(2),
      balance: (totalBilled - totalPaid).toFixed(2),
    };
  }, [data]);

  const itemBrands = useMemo(() => {
    const names = new Set<string>();
    for (const b of brandsData?.items ?? []) {
      if (b.name) names.add(b.name);
    }
    for (const i of data?.purchasedItems ?? []) {
      if (i.brandName) names.add(i.brandName);
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [brandsData?.items, data?.purchasedItems]);

  const paymentMethodOptions = useMemo(
    () => [
      { value: 'ALL', label: 'All Methods' },
      ...SUPPLIER_PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label })),
    ],
    [],
  );

  const itemBrandOptions = useMemo(
    () => [
      { value: 'ALL', label: 'All Brands' },
      ...itemBrands.map((brand) => ({ value: brand, label: brand })),
    ],
    [itemBrands],
  );

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    return (data?.payments ?? []).filter((p) => {
      if (paymentMethodFilter !== 'ALL' && p.paymentMethod !== paymentMethodFilter) return false;
      if (!matchesDateRange(p.paidAt, paymentFrom, paymentTo)) return false;
      if (!q) return true;
      return (
        (p.referenceNo ?? '').toLowerCase().includes(q) ||
        (p.grnNumber ?? '').toLowerCase().includes(q) ||
        p.paymentMethod.toLowerCase().includes(q)
      );
    });
  }, [data?.payments, paymentSearch, paymentMethodFilter, paymentFrom, paymentTo]);

  const filteredPurchasedItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return (data?.purchasedItems ?? []).filter((item) => {
      if (itemBrandFilter !== 'ALL' && item.brandName !== itemBrandFilter) return false;
      if (!matchesDateRange(item.purchasedAt, itemFrom, itemTo)) return false;
      if (!q) return true;
      return (
        item.itemName.toLowerCase().includes(q) ||
        item.brandName.toLowerCase().includes(q) ||
        item.grnNumber.toLowerCase().includes(q) ||
        item.measurementType.toLowerCase().includes(q)
      );
    });
  }, [data?.purchasedItems, itemSearch, itemBrandFilter, itemFrom, itemTo]);

  const filteredBills = useMemo(() => {
    const q = billSearch.trim().toLowerCase();
    return (data?.bills ?? []).filter((bill) => {
      if (!matchesDateRange(bill.createdAt, billFrom, billTo)) return false;
      if (!q) return true;
      return bill.grnNumber.toLowerCase().includes(q);
    });
  }, [data?.bills, billSearch, billFrom, billTo]);

  const paymentsPager = useClientPagination(filteredPayments);
  const itemsPager = useClientPagination(filteredPurchasedItems);
  const billsPager = useClientPagination(filteredBills);

  if (isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading supplier profile...</div>;
  }

  if (error || !data) {
    return (
      <Alert variant="destructive">
        <AlertDescription>
          {error instanceof ApiError ? error.message : 'Supplier not found'}
        </AlertDescription>
      </Alert>
    );
  }

  const { supplier, payments, purchasedItems, bills } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">{supplier.name}</h1>
            <Badge tone={supplier.active ? 'active' : 'suspended'}>
              {supplier.active ? 'Active' : 'Inactive'}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5" />
              {supplier.mobileNumber}
            </span>
            {supplier.email && (
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5" />
                {supplier.email}
              </span>
            )}
            {supplier.physicalAddress && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" />
                {supplier.physicalAddress}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => setEditOpen(true)}
            className="h-9 cursor-pointer rounded-full border-white/80 bg-white/75 px-4 text-xs font-semibold shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
          >
            <Pencil className="mr-1.5 h-3.5 w-3.5" />
            Edit Supplier
          </Button>
          <Button
            onClick={() => setPaymentOpen(true)}
            className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Record Payment
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
              <FileText className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold tracking-wider uppercase opacity-85">Total GRN Billed</p>
              <p
                className="mt-0.5 truncate text-2xl font-bold tracking-tight tabular-nums"
                title={`LKR ${totals.totalBilled}`}
              >
                LKR {formatCompactMoney(totals.totalBilled)}
              </p>
              <p className="mt-0.5 truncate text-[11px] opacity-80">
                {bills.length} GRN {bills.length === 1 ? 'bill' : 'bills'}
              </p>
            </div>
          </div>
        </div>

        <Card className={cn(LIQUID_GLASS_CARD, 'border-emerald-200/75 bg-emerald-50/65 p-5 dark:border-emerald-500/20 dark:bg-emerald-950/25')}>
          <div className="flex items-center gap-3.5">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-10 border-emerald-200/80 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/20 dark:text-emerald-300')}>
              <Banknote className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold tracking-wider text-emerald-700/80 uppercase dark:text-emerald-300/80">Total Paid</p>
              <p
                className="mt-0.5 truncate text-2xl font-bold tracking-tight text-emerald-700 tabular-nums dark:text-emerald-300"
                title={`LKR ${totals.totalPaid}`}
              >
                LKR {formatCompactMoney(totals.totalPaid)}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {payments.length} {payments.length === 1 ? 'payment' : 'payments'} recorded
              </p>
            </div>
          </div>
        </Card>

        <Card className={cn(LIQUID_GLASS_CARD, 'border-amber-200/80 bg-amber-50/70 p-5 dark:border-amber-500/25 dark:bg-amber-950/25')}>
          <div className="flex items-center gap-3.5">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-10 border-amber-200/80 bg-amber-500/15 text-amber-700 dark:border-amber-400/25 dark:bg-amber-500/20 dark:text-amber-300')}>
              <Wallet className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold tracking-wider text-amber-700/80 uppercase dark:text-amber-300/80">
                Outstanding Balance
              </p>
              <p
                className="mt-0.5 truncate text-2xl font-bold tracking-tight text-amber-700 tabular-nums dark:text-amber-300"
                title={`LKR ${totals.balance}`}
              >
                LKR {formatCompactMoney(totals.balance)}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                Remaining payable
              </p>
            </div>
          </div>
        </Card>
      </div>

      <Tabs defaultValue="payments" className="space-y-4">
        <TabsList className="flex h-auto flex-wrap justify-start gap-2.5 border-0 bg-transparent p-0">
          <TabsTrigger
            value="payments"
            className="h-9 flex-none cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
          >
            <CreditCard className="h-3.5 w-3.5" />
            Payment History
          </TabsTrigger>
          <TabsTrigger
            value="items"
            className="h-9 flex-none cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
          >
            <Package className="h-3.5 w-3.5" />
            Purchased Stock Items
          </TabsTrigger>
          <TabsTrigger
            value="bills"
            className="h-9 flex-none cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
          >
            <FileText className="h-3.5 w-3.5" />
            Bills / GRN Details
          </TabsTrigger>
        </TabsList>

        <TabsContent value="payments">
          <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
            <CardContent className="p-0">
              <div className="flex flex-wrap items-center gap-2.5 border-b border-white/60 px-6 py-4 dark:border-white/10">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 z-10 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={paymentSearch}
                    onChange={(e) => setPaymentSearch(e.target.value)}
                    placeholder="Search by reference, GRN no, or method..."
                    className="h-9 rounded-full border-white/80 bg-white/75 pl-9 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  />
                </div>
                <SearchableSelect
                  ariaLabel="Filter by payment method"
                  value={paymentMethodFilter}
                  onValueChange={setPaymentMethodFilter}
                  options={paymentMethodOptions}
                  placeholder="All Methods"
                  searchPlaceholder="Search method..."
                  className="w-44"
                  triggerClassName="h-9 rounded-full border-white/80 bg-white/75 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                />
                <DateRangePicker
                  value={{ from: paymentFrom, to: paymentTo }}
                  onChange={({ from, to }) => {
                    setPaymentFrom(from);
                    setPaymentTo(to);
                  }}
                  placeholder="Select date range"
                  className="w-60"
                  triggerClassName="rounded-full border-white/80 bg-white/75 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setPaymentSearch('');
                    setPaymentMethodFilter('ALL');
                    setPaymentFrom(today);
                    setPaymentTo(today);
                  }}
                  title="Reset filters"
                  className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3.5 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </Button>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Reference / GRN</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead className="text-right">Amount (LKR)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPayments.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                        {payments.length === 0
                          ? 'No payments recorded yet.'
                          : 'No matching payments found.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    paymentsPager.pagedItems.map((p) => {
                      const isBounced = p.status === 'BOUNCED';
                      return (
                        <TableRow key={p.id} className={isBounced ? 'opacity-75' : undefined}>
                          <TableCell>{formatDate(p.paidAt)}</TableCell>
                          <TableCell>
                            {p.referenceNo || p.grnNumber || '—'}
                            {p.grnNumber && p.referenceNo ? ` (${p.grnNumber})` : ''}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <Badge tone="info">{p.paymentMethod}</Badge>
                              {isBounced && <Badge tone="failed">BOUNCED</Badge>}
                            </div>
                          </TableCell>
                          <TableCell
                            className={`text-right font-mono ${
                              isBounced ? 'line-through text-muted-foreground' : ''
                            }`}
                          >
                            {p.amount}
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
                  total={paymentsPager.total}
                  limit={paymentsPager.limit}
                  offset={paymentsPager.offset}
                  onPageChange={paymentsPager.setOffset}
                  onLimitChange={paymentsPager.onLimitChange}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="items">
          <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
            <CardContent className="p-0">
              <div className="flex flex-wrap items-center gap-2.5 border-b border-white/60 px-6 py-4 dark:border-white/10">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 z-10 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                    placeholder="Search by item name, brand, or GRN no..."
                    className="h-9 rounded-full border-white/80 bg-white/75 pl-9 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  />
                </div>
                <SearchableSelect
                  ariaLabel="Filter by brand"
                  value={itemBrandFilter}
                  onValueChange={setItemBrandFilter}
                  options={itemBrandOptions}
                  placeholder="All Brands"
                  searchPlaceholder="Search brand..."
                  className="w-48"
                  triggerClassName="h-9 rounded-full border-white/80 bg-white/75 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                />
                <DateRangePicker
                  value={{ from: itemFrom, to: itemTo }}
                  onChange={({ from, to }) => {
                    setItemFrom(from);
                    setItemTo(to);
                  }}
                  placeholder="Select date range"
                  className="w-60"
                  triggerClassName="rounded-full border-white/80 bg-white/75 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setItemSearch('');
                    setItemBrandFilter('ALL');
                    setItemFrom(today);
                    setItemTo(today);
                  }}
                  title="Reset filters"
                  className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3.5 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </Button>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>GRN No</TableHead>
                    <TableHead>Item Name</TableHead>
                    <TableHead>Brand</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Unit Buying Price (LKR)</TableHead>
                    <TableHead className="text-right">Line Total (LKR)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPurchasedItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                        {purchasedItems.length === 0
                          ? 'No purchased stock items from this supplier yet.'
                          : 'No matching purchased items found.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    itemsPager.pagedItems.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>{formatDate(item.purchasedAt)}</TableCell>
                        <TableCell className="font-mono text-xs">{item.grnNumber}</TableCell>
                        <TableCell className="font-medium">
                          {item.itemName}{' '}
                          <span className="text-xs text-muted-foreground">
                            ({item.measurementType})
                          </span>
                        </TableCell>
                        <TableCell>{item.brandName}</TableCell>
                        <TableCell className="text-right">{item.quantity}</TableCell>
                        <TableCell className="text-right font-mono">{item.buyingPrice}</TableCell>
                        <TableCell className="text-right font-mono">{item.lineTotal}</TableCell>
                      </TableRow>
                    ))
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

        <TabsContent value="bills">
          <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
            <CardContent className="p-0">
              <div className="flex flex-wrap items-center gap-2.5 border-b border-white/60 px-6 py-4 dark:border-white/10">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 z-10 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={billSearch}
                    onChange={(e) => setBillSearch(e.target.value)}
                    placeholder="Search by GRN number..."
                    className="h-9 rounded-full border-white/80 bg-white/75 pl-9 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  />
                </div>
                <DateRangePicker
                  value={{ from: billFrom, to: billTo }}
                  onChange={({ from, to }) => {
                    setBillFrom(from);
                    setBillTo(to);
                  }}
                  placeholder="Select date range"
                  className="w-60"
                  triggerClassName="rounded-full border-white/80 bg-white/75 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setBillSearch('');
                    setBillFrom(today);
                    setBillTo(today);
                  }}
                  title="Reset filters"
                  className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3.5 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </Button>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>GRN No</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Total Amount (LKR)</TableHead>
                    <TableHead className="text-right">Items Count</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredBills.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                        {bills.length === 0
                          ? 'No GRN bills from this supplier yet.'
                          : 'No matching GRN bills found.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    billsPager.pagedItems.map((bill) => (
                      <TableRow
                        key={bill.id}
                        className="cursor-pointer hover:bg-muted/50"
                        onClick={() => setSelectedGrnId(bill.id)}
                      >
                        <TableCell className="font-mono font-medium">{bill.grnNumber}</TableCell>
                        <TableCell>{formatDate(bill.createdAt)}</TableCell>
                        <TableCell className="text-right font-mono font-medium">
                          {bill.totalAmount}
                        </TableCell>
                        <TableCell className="text-right">{bill.itemsCount}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              <div className="border-t border-white/50 bg-white/30 px-6 py-3 dark:border-white/10 dark:bg-white/[0.02]">
                <TablePagination
                  variant="compact"
                  total={billsPager.total}
                  limit={billsPager.limit}
                  offset={billsPager.offset}
                  onPageChange={billsPager.setOffset}
                  onLimitChange={billsPager.onLimitChange}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <RecordSupplierPaymentDialog
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        supplierId={supplier.id}
        bills={bills}
        payments={payments}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ['inventory-supplier-profile', id] });
          void queryClient.invalidateQueries({ queryKey: ['inventory-suppliers'] });
        }}
      />

      <AddSupplierDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        supplier={supplier}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ['inventory-supplier-profile', id] });
          void queryClient.invalidateQueries({ queryKey: ['inventory-suppliers'] });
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
