import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Eye, FileText, Search, Store } from 'lucide-react';
import { ResetButton, TableActionButton } from '@/components/action-buttons';
import { PatientAvatar } from '@/components/patient-avatar';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { PharmacyLabPos } from '@/features/billing/components/PharmacyLabPos';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

type PosInvoiceRow = {
  id: string;
  invoiceNumber: string | null;
  invoiceType: 'RECEPTION' | 'PRESCRIPTION' | 'WALK_IN';
  patientName: string;
  patientNumber: string;
  status: string;
  invoiceTotal: string;
  paid: string;
  balance: string;
  settlement: string;
  paymentMethods: string[];
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Cash',
  CARD_EXTERNAL: 'Card',
  BANK_TRANSFER: 'Bank Transfer',
};

function paymentMethodLabel(methods: string[] | undefined) {
  return (methods ?? []).map((m) => PAYMENT_METHOD_LABELS[m] ?? m).join(' + ') || '—';
}

function statusTone(status: string, settlement: string) {
  const value = status === 'ISSUED' ? settlement : status;
  if (value === 'PAID' || value === 'SETTLED') return 'active' as const;
  if (value === 'PARTIAL' || value === 'PARTIALLY_PAID' || value === 'ISSUED' || value === 'UNPAID') {
    return 'pending' as const;
  }
  if (value === 'VOID' || value === 'VOIDED' || value === 'CANCELLED') return 'suspended' as const;
  return 'default' as const;
}

function getTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date());
}

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export function PosPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'invoices' ? 'invoices' : 'pos';

  const [q, setQ] = useState('');
  const [fromDate, setFromDate] = useState(() => getTodayIso());
  const [toDate, setToDate] = useState(() => getTodayIso());
  const [paymentMethod, setPaymentMethod] = useState('ALL');
  const [invoiceStatus, setInvoiceStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<PosInvoiceRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleTabChange = (val: string) => {
    const next = new URLSearchParams(searchParams);
    if (val === 'invoices') {
      next.set('tab', 'invoices');
    } else {
      next.delete('tab');
    }
    setSearchParams(next, { replace: true });
  };

  const loadPosInvoices = useCallback(async () => {
    setError(null);
    const [rangeFrom, rangeTo] =
      fromDate && toDate && fromDate > toDate ? [toDate, fromDate] : [fromDate, toDate];

    const params = new URLSearchParams({
      limit: String(pageSize),
      offset: String((page - 1) * pageSize),
      invoiceType: 'PRESCRIPTION,WALK_IN',
    });
    if (q.trim()) params.set('q', q.trim());
    if (rangeFrom) params.set('from', rangeFrom);
    if (rangeTo) params.set('to', rangeTo);
    if (paymentMethod !== 'ALL') params.set('method', paymentMethod);
    if (invoiceStatus !== 'ALL') params.set('status', invoiceStatus);

    try {
      const data = await api<{ items: PosInvoiceRow[]; total: number }>(
        `/clinic/invoices?${params.toString()}`,
      );
      setItems(data.items);
      setTotal(data.total ?? data.items.length);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load POS invoices');
    }
  }, [q, fromDate, toDate, paymentMethod, invoiceStatus, page, pageSize]);

  useEffect(() => {
    void loadPosInvoices();
  }, [loadPosInvoices]);

  const handleResetFilters = () => {
    const today = getTodayIso();
    setQ('');
    setFromDate(today);
    setToDate(today);
    setPaymentMethod('ALL');
    setInvoiceStatus('ALL');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={cn(GLASS_ICON_CIRCLE, 'size-10')}>
            <Store className="size-5 text-[var(--doctor-accent-text,#2563EB)]" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Pharmacy &amp; Lab POS
            </h1>
            <p className="text-xs text-muted-foreground">
              1-click pending prescriptions, walk-in medicines &amp; lab billing
            </p>
          </div>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
        <TabsList className="flex h-auto flex-wrap justify-start gap-2.5 border-0 bg-transparent p-0">
          <TabsTrigger
            value="pos"
            className="h-9 flex-none cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
          >
            <Store className="size-3.5" />
            <span>POS Counter</span>
          </TabsTrigger>
          <TabsTrigger
            value="invoices"
            className="h-9 flex-none cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
          >
            <FileText className="size-3.5" />
            <span>POS Invoices</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pos" className="space-y-4 outline-none">
          <PharmacyLabPos onInvoiceCreated={() => void loadPosInvoices()} />
        </TabsContent>

        <TabsContent value="invoices" className="space-y-4 outline-none">
          <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
            <CardHeader className="gap-4 border-b border-white/60 pb-4 dark:border-white/10">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className={GLASS_ICON_CIRCLE}>
                    <FileText className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                  </div>
                  <div className="space-y-0.5">
                    <CardTitle className="text-base font-semibold">POS Invoices</CardTitle>
                    <CardDescription className="text-xs">
                      Pharmacy &amp; Lab bills (Prescriptions and Walk-in sales).
                    </CardDescription>
                  </div>
                </div>
                <div className="relative sm:w-72">
                  <Search className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={q}
                    onChange={(event) => {
                      setQ(event.target.value);
                      setPage(1);
                    }}
                    placeholder="Invoice, patient name, or ID"
                    className="h-9 rounded-full border-white/80 bg-white/75 pl-9 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-white/50 pt-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_auto] lg:items-end dark:border-white/10">
                <div className="space-y-1">
                  <Label
                    htmlFor="pos-inv-date-range"
                    className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                  >
                    Date Range
                  </Label>
                  <DateRangePicker
                    id="pos-inv-date-range"
                    value={{ from: fromDate, to: toDate }}
                    align="start"
                    className="w-full"
                    triggerClassName="rounded-full border-white/80 bg-white/75 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                    onChange={({ from, to }) => {
                      setFromDate(from);
                      setToDate(to);
                      setPage(1);
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor="pos-inv-method"
                    className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                  >
                    Payment Method
                  </Label>
                  <Select
                    value={paymentMethod}
                    onValueChange={(value) => {
                      setPaymentMethod(value);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      id="pos-inv-method"
                      className="h-9 w-full rounded-full border-white/80 bg-white/75 px-3.5 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                    >
                      <SelectValue placeholder="All Methods" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl border-white/80 bg-white/90 backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
                      <SelectItem value="ALL">All Methods</SelectItem>
                      <SelectItem value="CASH">Cash</SelectItem>
                      <SelectItem value="CARD_EXTERNAL">Card</SelectItem>
                      <SelectItem value="BANK_TRANSFER">Bank Transfer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor="pos-inv-status"
                    className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                  >
                    Status
                  </Label>
                  <Select
                    value={invoiceStatus}
                    onValueChange={(value) => {
                      setInvoiceStatus(value);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      id="pos-inv-status"
                      className="h-9 w-full rounded-full border-white/80 bg-white/75 px-3.5 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                    >
                      <SelectValue placeholder="All Statuses" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl border-white/80 bg-white/90 backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
                      <SelectItem value="ALL">All Statuses</SelectItem>
                      <SelectItem value="PAID">Paid</SelectItem>
                      <SelectItem value="PARTIALLY_PAID">Partially Paid</SelectItem>
                      <SelectItem value="UNPAID">Unpaid</SelectItem>
                      <SelectItem value="DRAFT">Draft</SelectItem>
                      <SelectItem value="VOIDED">Voided</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end">
                  <ResetButton
                    onClick={handleResetFilters}
                    className="h-9 rounded-full border-transparent bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)] hover:text-white"
                  />
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {error ? (
                <div className="m-4 rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                  {error}
                </div>
              ) : null}

              <Table>
                <TableHeader>
                  <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Invoice
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Type
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Patient
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Method
                    </TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Total (LKR)
                    </TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Paid (LKR)
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Status
                    </TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Action
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.length === 0 ? (
                    <TableRow className="border-white/50 dark:border-white/10">
                      <TableCell colSpan={8} className="py-12 text-center text-xs text-muted-foreground">
                        No POS invoices match the selected filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    items.map((inv) => (
                      <TableRow
                        key={inv.id}
                        className="border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                      >
                        <TableCell className="py-3 text-xs font-medium tabular-nums first:pl-6 last:pr-6">
                          {inv.invoiceNumber ?? 'DRAFT'}
                        </TableCell>
                        <TableCell className="py-3 first:pl-6 last:pr-6">
                          <Badge
                            tone={inv.invoiceType === 'PRESCRIPTION' ? 'active' : 'default'}
                            className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                          >
                            {inv.invoiceType === 'PRESCRIPTION' ? 'Prescription' : 'Walk-in'}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-3 first:pl-6 last:pr-6">
                          <div className="flex items-center gap-2">
                            <PatientAvatar
                              patientId={inv.patientNumber || inv.id}
                              displayName={inv.patientName}
                              size="sm"
                              className="shrink-0"
                            />
                            <div>
                              <div className="text-xs font-medium">{inv.patientName}</div>
                              <div className="text-[10px] text-muted-foreground tabular-nums">
                                {inv.patientNumber}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="py-3 text-xs first:pl-6 last:pr-6">
                          {paymentMethodLabel(inv.paymentMethods)}
                        </TableCell>
                        <TableCell className="py-3 text-right text-xs tabular-nums first:pl-6 last:pr-6">
                          {inv.invoiceTotal}
                        </TableCell>
                        <TableCell className="py-3 text-right text-xs tabular-nums first:pl-6 last:pr-6">
                          {inv.paid}
                        </TableCell>
                        <TableCell className="py-3 first:pl-6 last:pr-6">
                          <Badge
                            tone={statusTone(inv.status, inv.settlement)}
                            className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                          >
                            {inv.status === 'ISSUED' ? inv.settlement : inv.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-3 text-right first:pl-6 last:pr-6">
                          <TableActionButton
                            asChild
                            label={`View / Print ${inv.invoiceNumber ?? 'draft invoice'}`}
                            className="rounded-full"
                          >
                            <Link to={`/billing/invoices/${inv.id}`}>
                              <Eye className="size-3.5" />
                            </Link>
                          </TableActionButton>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>

              <div className="border-t border-white/50 bg-white/30 px-6 py-3 dark:border-white/10 dark:bg-white/[0.02]">
                <TablePagination
                  variant="compact"
                  total={total}
                  limit={pageSize}
                  offset={(page - 1) * pageSize}
                  pageSizeOptions={[...PAGE_SIZE_OPTIONS]}
                  onPageChange={(nextOffset) => setPage(Math.floor(nextOffset / pageSize) + 1)}
                  onLimitChange={(nextLimit) => {
                    setPageSize(nextLimit);
                    setPage(1);
                  }}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
