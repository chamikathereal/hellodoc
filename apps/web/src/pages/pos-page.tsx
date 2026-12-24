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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TablePagination } from '@/components/ui/table-pagination';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PharmacyLabPos } from '@/features/billing/components/PharmacyLabPos';
import { api, ApiError } from '@/lib/api';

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Store className="size-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Pharmacy &amp; Lab POS</h1>
            <p className="text-xs text-muted-foreground">
              1-click pending prescriptions, walk-in medicines &amp; lab billing
            </p>
          </div>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
        <TabsList className="inline-flex h-auto gap-1 bg-muted/60 p-1">
          <TabsTrigger
            value="pos"
            className="gap-1.5 cursor-pointer text-xs sm:text-sm data-[state=active]:border-primary/35 data-[state=active]:border-b-2 data-[state=active]:border-b-primary data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none"
          >
            <Store className="size-4" />
            <span>POS Counter</span>
          </TabsTrigger>
          <TabsTrigger
            value="invoices"
            className="gap-1.5 cursor-pointer text-xs sm:text-sm data-[state=active]:border-primary/35 data-[state=active]:border-b-2 data-[state=active]:border-b-primary data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none"
          >
            <FileText className="size-4" />
            <span>POS Invoices</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pos" className="space-y-4 outline-none">
          <PharmacyLabPos onInvoiceCreated={() => void loadPosInvoices()} />
        </TabsContent>

        <TabsContent value="invoices" className="space-y-4 outline-none">
          <Card className="overflow-hidden border-border shadow-none">
            <CardHeader className="gap-4 border-b border-border/70 pb-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <FileText className="size-4" />
                  </div>
                  <div className="space-y-0.5">
                    <CardTitle className="text-base font-semibold">POS Invoices</CardTitle>
                    <CardDescription className="text-xs">
                      Pharmacy &amp; Lab bills (Prescriptions and Walk-in sales).
                    </CardDescription>
                  </div>
                </div>
                <div className="relative sm:w-72">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={q}
                    onChange={(event) => {
                      setQ(event.target.value);
                      setPage(1);
                    }}
                    placeholder="Invoice, patient name, or ID"
                    className="h-9 pl-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-border/60 pt-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_auto] lg:items-end">
                <div className="space-y-1">
                  <Label htmlFor="pos-inv-date-range" className="text-xs text-muted-foreground">
                    Date Range
                  </Label>
                  <DateRangePicker
                    id="pos-inv-date-range"
                    value={{ from: fromDate, to: toDate }}
                    align="start"
                    className="w-full"
                    onChange={({ from, to }) => {
                      setFromDate(from);
                      setToDate(to);
                      setPage(1);
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pos-inv-method" className="text-xs text-muted-foreground">
                    Payment Method
                  </Label>
                  <select
                    id="pos-inv-method"
                    value={paymentMethod}
                    onChange={(e) => {
                      setPaymentMethod(e.target.value);
                      setPage(1);
                    }}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs focus:ring-1 focus:ring-primary"
                  >
                    <option value="ALL">All Methods</option>
                    <option value="CASH">Cash</option>
                    <option value="CARD_EXTERNAL">Card</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pos-inv-status" className="text-xs text-muted-foreground">
                    Status
                  </Label>
                  <select
                    id="pos-inv-status"
                    value={invoiceStatus}
                    onChange={(e) => {
                      setInvoiceStatus(e.target.value);
                      setPage(1);
                    }}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs focus:ring-1 focus:ring-primary"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="PAID">Paid</option>
                    <option value="PARTIALLY_PAID">Partially Paid</option>
                    <option value="UNPAID">Unpaid</option>
                    <option value="DRAFT">Draft</option>
                    <option value="VOIDED">Voided</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <ResetButton onClick={handleResetFilters} className="h-9 text-xs" />
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {error ? (
                <div className="m-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                  {error}
                </div>
              ) : null}

              <Table>
                <TableHeader className="bg-muted/40">
                  <TableRow>
                    <TableHead>Invoice</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead className="text-right">Total (LKR)</TableHead>
                    <TableHead className="text-right">Paid (LKR)</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="py-10 text-center text-xs text-muted-foreground">
                        No POS invoices match the selected filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    items.map((inv) => (
                      <TableRow key={inv.id}>
                        <TableCell className="font-mono text-xs font-medium">
                          {inv.invoiceNumber ?? 'DRAFT'}
                        </TableCell>
                        <TableCell>
                          <Badge tone={inv.invoiceType === 'PRESCRIPTION' ? 'active' : 'default'}>
                            {inv.invoiceType === 'PRESCRIPTION' ? 'Prescription' : 'Walk-in'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <PatientAvatar
                              patientId={inv.patientNumber || inv.id}
                              displayName={inv.patientName}
                              size="sm"
                              className="shrink-0"
                            />
                            <div>
                              <div className="text-xs font-medium">{inv.patientName}</div>
                              <div className="font-mono text-[10px] text-muted-foreground">
                                {inv.patientNumber}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">{paymentMethodLabel(inv.paymentMethods)}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{inv.invoiceTotal}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{inv.paid}</TableCell>
                        <TableCell>
                          <Badge tone={statusTone(inv.status, inv.settlement)}>
                            {inv.status === 'ISSUED' ? inv.settlement : inv.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <TableActionButton
                            asChild
                            label={`View / Print ${inv.invoiceNumber ?? 'draft invoice'}`}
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

              <div className="border-t border-border/60 p-3">
                <TablePagination
                  variant="pill"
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
