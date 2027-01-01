import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Eye,
  FileText,
  Receipt,
  Search,
  Store,
} from 'lucide-react';
import { ResetButton, TableActionButton } from '@/components/action-buttons';
import { InvoiceFormDialog } from '@/components/invoice-form-dialog';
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
import { PosRegister } from '@/features/billing/components/PosRegister';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

type InvoiceRow = {
  id: string;
  invoiceNumber: string | null;
  patientName: string;
  patientNumber: string;
  status: string;
  invoiceTotal: string;
  paid: string;
  balance: string;
  settlement: string;
  /** Every method used to pay the invoice, in the order first used. */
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

export function InvoicesPage() {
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

  const [items, setItems] = useState<InvoiceRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const handleTabChange = (val: string) => {
    const next = new URLSearchParams(searchParams);
    if (val === 'invoices') {
      next.set('tab', 'invoices');
    } else {
      next.delete('tab');
    }
    setSearchParams(next, { replace: true });
  };

  const openCreate = useCallback(() => setCreateOpen(true), []);

  const closeCreate = useCallback(
    (open: boolean) => {
      setCreateOpen(open);
      if (!open) {
        const next = new URLSearchParams(searchParams);
        next.delete('create');
        setSearchParams(next, { replace: true });
      }
    },
    [searchParams, setSearchParams],
  );

  useEffect(() => {
    if (searchParams.get('create') === '1') openCreate();
  }, [searchParams, openCreate]);

  const load = useCallback(
    async (opts?: {
      search?: string;
      from?: string;
      to?: string;
      method?: string;
      status?: string;
      pageNum?: number;
      limitNum?: number;
    }) => {
      setError(null);
      const searchVal = opts?.search ?? q;
      const fromVal = opts?.from !== undefined ? opts.from : fromDate;
      const toVal = opts?.to !== undefined ? opts.to : toDate;
      const methodVal = opts?.method ?? paymentMethod;
      const statusVal = opts?.status ?? invoiceStatus;
      const pageVal = opts?.pageNum ?? page;
      const limitVal = opts?.limitNum ?? pageSize;
      const [rangeFrom, rangeTo] =
        fromVal && toVal && fromVal > toVal ? [toVal, fromVal] : [fromVal, toVal];

      const params = new URLSearchParams({
        limit: String(limitVal),
        offset: String((pageVal - 1) * limitVal),
        invoiceType: 'RECEPTION',
      });
      if (searchVal.trim()) params.set('q', searchVal.trim());
      if (rangeFrom) params.set('from', rangeFrom);
      if (rangeTo) params.set('to', rangeTo);
      if (methodVal !== 'ALL') params.set('method', methodVal);
      if (statusVal !== 'ALL') params.set('status', statusVal);

      try {
        const data = await api<{ items: InvoiceRow[]; total?: number }>(
          `/clinic/invoices?${params.toString()}`,
        );
        setItems(data.items);
        setTotal(data.total ?? data.items.length);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Unable to load invoices');
      }
    },
    [q, fromDate, toDate, paymentMethod, invoiceStatus, page, pageSize],
  );

  useEffect(() => {
    void load();
  }, [load]);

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
            <Receipt className="size-5 text-[var(--doctor-accent-text,#2563EB)]" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Invoices &amp; Reception Billing
            </h1>
            <p className="text-xs text-muted-foreground">
              Create reception bills, collect visit fees, and manage clinic invoices
            </p>
          </div>
        </div>
      </div>

      {/* Tabs Container */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
        <TabsList className="flex h-auto flex-wrap justify-start gap-2.5 border-0 bg-transparent p-0">
          <TabsTrigger
            value="pos"
            className="h-9 flex-none cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
          >
            <Store className="size-3.5" />
            <span>Reception Billing</span>
          </TabsTrigger>
          <TabsTrigger
            value="invoices"
            className="h-9 flex-none cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
          >
            <FileText className="size-3.5" />
            <span>Invoices</span>
          </TabsTrigger>
        </TabsList>

        {/* ======================================================== */}
        {/* TAB 1: Point of Sale (POS) Counter UI                    */}
        {/* ======================================================== */}
        <TabsContent value="pos" className="space-y-4 outline-none">
          <PosRegister
            onInvoiceCreated={() => void load()}
            onSwitchToInvoices={() => handleTabChange('invoices')}
          />
        </TabsContent>

        {/* ======================================================== */}
        {/* TAB 2: Invoices Historical Table                         */}
        {/* ======================================================== */}
        <TabsContent value="invoices" className="space-y-4 outline-none">
          <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
            <CardHeader className="gap-4 border-b border-white/60 pb-4 dark:border-white/10">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className={GLASS_ICON_CIRCLE}>
                    <Receipt className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                  </div>
                  <div className="space-y-0.5">
                    <CardTitle className="text-base font-semibold">Invoice list</CardTitle>
                    <CardDescription className="text-xs">
                      Search by invoice number, patient name, or ID.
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

              {/* Date range, Payment Method, and Status filters */}
              <div className="grid grid-cols-1 gap-3 border-t border-white/50 pt-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_auto] lg:items-end dark:border-white/10">
                <div className="space-y-1">
                  <Label
                    htmlFor="inv-date-range"
                    className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                  >
                    Date Range
                  </Label>
                  <DateRangePicker
                    id="inv-date-range"
                    value={{ from: fromDate, to: toDate }}
                    align="start"
                    className="w-full"
                    triggerClassName="rounded-full border-white/80 bg-white/75 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                    onChange={(next) => {
                      setFromDate(next.from);
                      setToDate(next.to);
                      setPage(1);
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor="inv-payment-method"
                    className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                  >
                    Payment Method
                  </Label>
                  <Select
                    value={paymentMethod}
                    onValueChange={(val) => {
                      setPaymentMethod(val);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      id="inv-payment-method"
                      className="h-9 w-full rounded-full border-white/80 bg-white/75 px-3.5 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                    >
                      <SelectValue placeholder="All methods" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl border-white/80 bg-white/95 backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                      <SelectItem value="ALL">All methods</SelectItem>
                      <SelectItem value="CASH">Cash</SelectItem>
                      <SelectItem value="CARD_EXTERNAL">Card</SelectItem>
                      <SelectItem value="BANK_TRANSFER">Bank Transfer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor="inv-status"
                    className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                  >
                    Invoice Status
                  </Label>
                  <Select
                    value={invoiceStatus}
                    onValueChange={(val) => {
                      setInvoiceStatus(val);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      id="inv-status"
                      className="h-9 w-full rounded-full border-white/80 bg-white/75 px-3.5 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                    >
                      <SelectValue placeholder="All statuses" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl border-white/80 bg-white/95 backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                      <SelectItem value="ALL">All statuses</SelectItem>
                      <SelectItem value="DRAFT">Draft</SelectItem>
                      <SelectItem value="PAID">Paid</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end gap-2">
                  <ResetButton
                    onClick={handleResetFilters}
                    className="h-9 rounded-full border-transparent bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)] hover:text-white"
                    title="Reset filters to today"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {error ? <p className="px-6 py-3 text-sm text-destructive">{error}</p> : null}
              <Table>
                <TableHeader>
                  <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Invoice
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Patient
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Total (LKR)
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Paid (LKR)
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Balance (LKR)
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Payment Method
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Status
                    </TableHead>
                    <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.length === 0 ? (
                    <TableRow className="border-white/50 dark:border-white/10">
                      <TableCell colSpan={8} className="py-12 text-center text-muted-foreground">
                        <FileText className="mx-auto mb-2 size-6 opacity-30" />
                        <p className="text-sm font-medium">No invoices found</p>
                        <p className="text-xs">Try adjusting the date or status filters, or switch to POS to record a checkout.</p>
                      </TableCell>
                    </TableRow>
                  ) : (
                    items.map((item) => {
                      const isDraft = item.status === 'DRAFT';
                      const label = item.status === 'ISSUED' ? item.settlement : item.status;
                      return (
                        <TableRow
                          key={item.id}
                          className="border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                        >
                          <TableCell className="py-3 text-xs font-medium text-foreground tabular-nums first:pl-6 last:pr-6">
                            {item.invoiceNumber ?? 'Draft'}
                          </TableCell>
                          <TableCell className="py-3 text-foreground first:pl-6 last:pr-6">
                            <div className="flex items-center gap-2.5">
                              <PatientAvatar
                                patientId={item.patientNumber || item.id}
                                displayName={item.patientName}
                                size="sm"
                                className="shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="truncate text-sm font-medium">{item.patientName}</div>
                                <span className="text-xs text-muted-foreground tabular-nums">
                                  {item.patientNumber}
                                </span>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="py-3 text-xs font-semibold text-foreground tabular-nums first:pl-6 last:pr-6">
                            {item.invoiceTotal}
                          </TableCell>
                          <TableCell className="py-3 text-xs text-muted-foreground tabular-nums first:pl-6 last:pr-6">
                            {item.paid}
                          </TableCell>
                          <TableCell
                            className={`py-3 text-xs tabular-nums first:pl-6 last:pr-6 ${
                              item.balance !== '0.00'
                                ? 'font-semibold text-amber-700 dark:text-amber-300'
                                : 'text-muted-foreground'
                            }`}
                          >
                            {item.balance}
                          </TableCell>
                          <TableCell className="py-3 text-sm text-foreground first:pl-6 last:pr-6">
                            {paymentMethodLabel(item.paymentMethods)}
                          </TableCell>
                          <TableCell className="py-3 first:pl-6 last:pr-6">
                            {isDraft ? (
                              <Link
                                to={`/billing/invoices/${item.id}`}
                                title="Open draft invoice"
                                className="inline-flex items-center rounded-full border border-sky-500/30 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-sky-700 uppercase transition-colors hover:bg-sky-500/25 dark:bg-sky-500/20 dark:text-sky-300 dark:hover:bg-sky-500/30"
                              >
                                Draft
                              </Link>
                            ) : (
                              <Badge
                                tone={statusTone(item.status, item.settlement)}
                                className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                              >
                                {label}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="py-3 text-right first:pl-6 last:pr-6">
                            <div className="flex items-center justify-end gap-1.5">
                              <TableActionButton
                                asChild
                                label={`View / Print ${item.invoiceNumber ?? 'draft invoice'}`}
                                className="rounded-full"
                              >
                                <Link to={`/billing/invoices/${item.id}`}>
                                  <Eye className="size-3.5" />
                                </Link>
                              </TableActionButton>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>

              {/* Pagination Footer */}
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

      <InvoiceFormDialog
        open={createOpen}
        onOpenChange={closeCreate}
        onCreated={() => void load()}
      />
    </div>
  );
}
