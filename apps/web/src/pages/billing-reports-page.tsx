import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Coins,
  CreditCard,
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  Landmark,
  SearchX,
  Stethoscope,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { exportReport, type ExportableReport, type ExportFormat } from '@/features/billing/report-export';
import { api, ApiError } from '@/lib/api';
import { useClinicAuth } from '@/lib/auth';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { formatCompactMoney } from '@/lib/utils';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api';

type CollectionsReport = {
  from: string;
  to: string;
  invoiced: string;
  cash: string;
  cardExternal: string;
  bankTransfer: string;
  collections: string;
  refunds: string;
  credits: string;
  netCollections: string;
  outstanding: string;
  invoicesIssued: number;
  paymentsRecorded: number;
  note: string;
};

type CategoryReport = {
  category: string;
  title: string;
  from: string;
  to: string;
  columns: Array<{ key: string; label: string; align?: 'left' | 'right' }>;
  rows: Array<Record<string, string | number | null>>;
  summary: Array<{ label: string; value: string }>;
  truncated: boolean;
};

type Category =
  | 'collections'
  | 'doctor-revenue'
  | 'session-collections'
  | 'invoices'
  | 'appointments'
  | 'doctors'
  | 'patients';

const CATEGORIES: Array<{ id: Category; label: string; description: string; managerOnly: boolean }> = [
  {
    id: 'collections',
    label: 'Collections',
    description: 'Confirmed receipts and balances for the selected date range.',
    managerOnly: false,
  },
  {
    id: 'doctor-revenue',
    label: 'Doctor revenue',
    description: 'Invoiced amounts, payment breakdown, and service-wise revenue per doctor.',
    managerOnly: true,
  },
  {
    id: 'session-collections',
    label: 'Session collections',
    description: 'Session-wise revenue, cash, card, bank transfers and net collections for each consultation session.',
    managerOnly: true,
  },
  {
    id: 'invoices',
    label: 'Invoices',
    description: 'Every invoice in the period with totals, payments, credits and balances.',
    managerOnly: false,
  },
  {
    id: 'appointments',
    label: 'Appointments',
    description: 'Appointment details by session date: doctor, patient, queue number and status.',
    managerOnly: true,
  },
  {
    id: 'doctors',
    label: 'Doctors',
    description: 'Sessions, appointments, completed consultations and invoiced amounts per doctor.',
    managerOnly: true,
  },
  {
    id: 'patients',
    label: 'Patients',
    description: 'Patients seen or registered in the period, with visit counts and invoiced amounts.',
    managerOnly: true,
  },
];

function collectionsToExport(report: CollectionsReport, clinicName?: string | null): ExportableReport {
  const metrics: Array<[string, string]> = [
    ['Cash collected', report.cash],
    ['Card recorded', report.cardExternal],
    ['Bank transfers recorded', report.bankTransfer],
    ['Total collections', report.collections],
    ['Outstanding balances', report.outstanding],
  ];
  return {
    title: 'Collections report',
    clinicName,
    from: report.from,
    to: report.to,
    columns: [
      { key: 'metric', label: 'Metric' },
      { key: 'value', label: 'Amount (LKR)', align: 'right' },
    ],
    rows: metrics.map(([metric, value]) => ({ metric, value })),
    summary: [
      { label: 'Invoices issued', value: String(report.invoicesIssued) },
      { label: 'Payments recorded', value: String(report.paymentsRecorded) },
      { label: 'Total collections', value: formatDisplayMoney(report.collections) },
    ],
  };
}

const STICKY_COLUMN_CONFIG: Partial<Record<Category, number[]>> = {
  doctors: [200],
  'session-collections': [112, 152, 180],
};

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function formatReportDate(raw: string): string {
  const m = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/);
  if (!m) return raw;
  const monthIdx = Number(m[2]) - 1;
  const monthName = SHORT_MONTHS[monthIdx];
  if (!monthName) return raw;
  const rest = raw.trim().slice(10);
  return `${m[3]}-${monthName}-${m[1]}${rest}`;
}

function formatTableMoney(raw: string): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return raw;
  return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function renderColumnHeader(label: string) {
  if (label.endsWith(' (LKR)')) {
    const main = label.slice(0, -6);
    return (
      <>
        <span>{main}</span>
        <span className="block text-[10px] font-medium opacity-75">(LKR)</span>
      </>
    );
  }
  return label;
}

function renderTimeRangeValue(raw: string) {
  const match = raw
    .trim()
    .match(/^(\d{1,2}:\d{2}(?:\s*[AP]M)?)\s*(?:-|–|—|to)\s*(\d{1,2}:\d{2}(?:\s*[AP]M)?)$/i);
  if (!match) return null;
  return (
    <div className="leading-tight whitespace-nowrap">
      <div>{match[1]}</div>
      <div className="text-[11px] text-muted-foreground">{match[2]}</div>
    </div>
  );
}

const COLLECTION_METRIC_ICONS: Record<string, typeof Banknote> = {
  'Cash collected': Banknote,
  'Card recorded': CreditCard,
  'Bank transfers recorded': Landmark,
  'Total collections': Coins,
  'Outstanding balances': AlertTriangle,
  'Invoices issued': FileText,
  'Payments recorded': CreditCard,
};

function formatDisplayMoney(raw: string): string {
  const num = parseFloat(raw);
  if (!Number.isFinite(num)) return raw;
  return `LKR ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getStatusBadgeTone(val: string): 'active' | 'pending' | 'info' | 'failed' | 'suspended' | 'default' {
  switch (val.toUpperCase()) {
    case 'ISSUED':
    case 'PAID':
    case 'OPEN':
    case 'COMPLETED':
    case 'ACTIVE':
    case 'YES':
      return 'active';
    case 'CONFIRMED':
    case 'CHECKED IN':
    case 'SCHEDULED':
      return 'info';
    case 'DRAFT':
    case 'CALLED':
    case 'PAUSED':
    case 'PENDING':
      return 'pending';
    case 'CANCELLED':
    case 'FAILED':
      return 'failed';
    case 'CLOSED':
    case 'RESCHEDULED':
    case 'NO':
      return 'suspended';
    default:
      return 'default';
  }
}

const MONO_ID_KEYS = new Set([
  'invoice_number',
  'patient_number',
  'registration_number',
  'booking_reference',
  'queue_display',
]);

const PRIMARY_NAME_KEYS = new Set(['doctor', 'patient_name']);

function getStickyColumnProps(category: Category, colIndex: number) {
  const widths = STICKY_COLUMN_CONFIG[category];
  if (!widths || colIndex >= widths.length) return null;
  const width = widths[colIndex]!;
  const left = widths.slice(0, colIndex).reduce((sum, w) => sum + w, 0);
  const isLastSticky = colIndex === widths.length - 1;
  return {
    isLastSticky,
    style: {
      left: `${left}px`,
      width: `${width}px`,
      minWidth: `${width}px`,
      maxWidth: `${width}px`,
    } satisfies React.CSSProperties,
  };
}

export function BillingReportsPage() {
  const { user } = useClinicAuth();
  const isManager = user?.role === 'clinic_manager';
  const categories = useMemo(
    () => CATEGORIES.filter((c) => isManager || !c.managerOnly),
    [isManager],
  );

  const [category, setCategory] = useState<Category>('collections');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [collections, setCollections] = useState<CollectionsReport | null>(null);
  const [categoryReport, setCategoryReport] = useState<CategoryReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [markingDoctorId, setMarkingDoctorId] = useState<string | null>(null);
  const [confirmPayRow, setConfirmPayRow] = useState<Record<string, string | number | null> | null>(null);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [limit, setLimit] = useState(10);

  /** Loads the report and returns it in export form, or null if it could not be loaded. */
  async function load(
    target: Category = category,
    start = from,
    end = to,
  ): Promise<ExportableReport | null> {
    if (start && end && start > end) {
      setError('The From date must be on or before the To date');
      return null;
    }
    setOffset(0);
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (start) params.set('from', start);
    if (end) params.set('to', end);
    try {
      if (target === 'collections') {
        const data = await api<CollectionsReport>(`/clinic/billing/reports/daily?${params.toString()}`);
        setCollections(data);
        if (!start) setFrom(data.from);
        if (!end) setTo(data.to);
        return collectionsToExport(data, user?.clinicName);
      } else {
        setCategoryReport(null);
        const data = await api<CategoryReport>(
          `/clinic/billing/reports/category/${target}?${params.toString()}`,
        );
        setCategoryReport(data);
        if (!start) setFrom(data.from);
        if (!end) setTo(data.to);
        return { ...data, clinicName: user?.clinicName };
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Report failed');
      return null;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load('collections');
  }, []);

  const active = CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0]!;

  const exportable: ExportableReport | null =
    category === 'collections'
      ? collections
        ? collectionsToExport(collections, user?.clinicName)
        : null
      : categoryReport && categoryReport.category === category
        ? { ...categoryReport, clinicName: user?.clinicName }
        : null;

  const handleMarkDoctorPaid = async (row: Record<string, string | number | null>) => {
    if (!shownReport || !row.doctor_id) return;
    const doctorId = String(row.doctor_id);
    setMarkingDoctorId(doctorId);
    try {
      await api(`/clinic/billing/reports/doctors/${doctorId}/mark-paid`, {
        method: 'POST',
        json: {
          from: shownReport.from,
          to: shownReport.to,
          amount: String(row.consultation_fee ?? '0.00'),
        },
      });
      setCategoryReport((prev) => {
        if (!prev || prev.category !== 'doctors') return prev;
        return {
          ...prev,
          rows: prev.rows.map((r) =>
            String(r.doctor_id) === doctorId ? { ...r, payment_status: 'PAID' } : r,
          ),
        };
      });
      notify.success('Doctor consultation fee marked as paid');
      setConfirmPayRow(null);
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Unable to mark as paid');
    } finally {
      setMarkingDoctorId(null);
    }
  };

  const runExport = async (format: ExportFormat) => {
    if (!exportable) return;
    setExporting(format);
    try {
      // Export the dates shown in the filters, even if Apply was not clicked after changing them.
      const report =
        exportable.from === from && exportable.to === to ? exportable : await load();
      if (!report) return;
      if (category === 'collections' && format === 'csv') {
        // Keep the existing audited server-side CSV export for collections.
        const params = new URLSearchParams();
        params.set('from', report.from);
        params.set('to', report.to);
        const res = await fetch(`${API_BASE}/clinic/billing/reports/export?${params.toString()}`, {
          credentials: 'include',
        });
        if (!res.ok) throw new Error('Export failed');
        const text = await res.text();
        const blob = new Blob([text], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'hellodoc-collections.csv';
        link.click();
        URL.revokeObjectURL(url);
      } else {
        await exportReport(report, format);
      }
    } catch (err) {
      notify.error(err, 'Export failed');
    } finally {
      setExporting(null);
    }
  };

  const collectionRows: Array<[string, string]> = collections
    ? [
      ['Cash collected', formatDisplayMoney(collections.cash)],
      ['Card recorded', formatDisplayMoney(collections.cardExternal)],
      ['Bank transfers recorded', formatDisplayMoney(collections.bankTransfer)],
      ['Total collections', formatDisplayMoney(collections.collections)],
      ['Outstanding balances', formatDisplayMoney(collections.outstanding)],
      ['Invoices issued', String(collections.invoicesIssued)],
      ['Payments recorded', String(collections.paymentsRecorded)],
    ]
    : [];

  const shownReport = categoryReport && categoryReport.category === category ? categoryReport : null;

  return (
    // Dark mode: lighter secondary text on this page so report details stay readable.
    <div className="space-y-6 dark:[--muted-foreground:#d4d4d4]">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl md:text-3xl">Billing reports</h1>
        <p className="mt-0.5 hidden text-sm text-muted-foreground sm:block">
          Choose a report, set the date range, then export to PDF, Excel or CSV.
        </p>
      </div>

      <Tabs
        value={category}
        onValueChange={(value) => {
          const next = value as Category;
          setCategory(next);
          void load(next);
        }}
      >
        <TabsList className="h-auto flex-wrap">
          {categories.map((c) => (
            <TabsTrigger key={c.id} value={c.id}>
              {c.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Card className="overflow-hidden shadow-none">
        <CardHeader className="gap-4 border-0 pb-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
              <FileText className="size-5" />
            </div>
            <div className="space-y-0.5">
              <CardTitle className="text-base font-semibold">
                {category === 'collections' ? 'Collections Report' : shownReport?.title ?? `${active.label} report`}
              </CardTitle>
              <CardDescription>{active.description}</CardDescription>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-56 space-y-1">
              <Label className="text-xs text-muted-foreground">Date Range</Label>
              <DateRangePicker
                value={{ from, to }}
                align="end"
                disabled={loading}
                onChange={(next) => {
                  setFrom(next.from);
                  setTo(next.to);
                  void load(category, next.from, next.to);
                }}
              />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  disabled={!exportable || loading || exporting !== null}
                >
                  <Download className="size-4" />
                  {exporting ? 'Exporting…' : 'Export'}
                  <ChevronDown className="size-4 opacity-75" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => void runExport('pdf')}>
                  <FileText />
                  PDF
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void runExport('xlsx')}>
                  <FileSpreadsheet />
                  Excel
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void runExport('csv')}>
                  <FileDown />
                  CSV
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>
        <CardContent className="px-0 pt-0 pb-0">
          {error ? <p className="px-6 py-4 text-sm text-destructive">{error}</p> : null}

          {category === 'collections' ? (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Metric</TableHead>
                    <TableHead className="text-right">Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {collectionRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={2} className="py-12 text-center text-muted-foreground">
                        <SearchX className="mx-auto mb-2 size-6 opacity-30" />
                        <p className="text-sm font-medium">
                          {loading ? 'Loading report…' : 'No report loaded'}
                        </p>
                      </TableCell>
                    </TableRow>
                  ) : (
                    collectionRows.map(([label, value]) => {
                      const isTotal = label === 'Total collections';
                      const isOutstanding = label === 'Outstanding balances';
                      const isPositiveOutstanding = isOutstanding && value !== 'LKR 0.00';
                      const Icon = COLLECTION_METRIC_ICONS[label] ?? FileText;
                      return (
                        <TableRow
                          key={label}
                          className={
                            isTotal
                              ? 'bg-emerald-500/8 hover:bg-emerald-500/12 dark:bg-emerald-500/12 dark:hover:bg-emerald-500/18'
                              : undefined
                          }
                        >
                          <TableCell
                            className={cn(
                              'py-3 pl-6',
                              isTotal
                                ? 'font-bold text-emerald-800 dark:text-emerald-300'
                                : 'font-medium text-foreground/90',
                            )}
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className={cn(
                                  'flex size-7 shrink-0 items-center justify-center rounded-md',
                                  isTotal
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : isPositiveOutstanding
                                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                      : 'bg-muted text-muted-foreground',
                                )}
                              >
                                <Icon className="size-3.5" />
                              </span>
                              <span>{label}</span>
                            </div>
                          </TableCell>
                          <TableCell
                            className={cn(
                              'py-3 pr-6 text-right font-mono text-xs tabular-nums',
                              isTotal
                                ? 'font-bold text-emerald-800 dark:text-emerald-300'
                                : isPositiveOutstanding
                                  ? 'font-semibold text-amber-700 dark:text-amber-300'
                                  : 'font-medium text-foreground',
                            )}
                          >
                            {value}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </>
          ) : (
            <>
              {shownReport ? (
                category === 'doctor-revenue' ? (
                  (() => {
                    const byLabel = new Map(shownReport.summary.map((item) => [item.label, item.value]));
                    const invoiced = byLabel.get('Invoiced (LKR)') ?? '0.00';
                    const cash = byLabel.get('Cash (LKR)') ?? '0.00';
                    const card = byLabel.get('Card (LKR)') ?? '0.00';
                    const bank = byLabel.get('Bank transfers (LKR)') ?? '0.00';
                    const docFee = byLabel.get('Doctor Consultation Fee (LKR)') ?? '0.00';
                    const clinicFee = byLabel.get('Clinic / Facility Fee (LKR)') ?? '0.00';
                    const additionalFee = byLabel.get('Additional Services Fee (LKR)') ?? '0.00';

                    return (
                      <div className="grid grid-cols-1 gap-3 border-b border-border/50 px-6 pb-4 md:grid-cols-2">
                        <div className="rounded-xl border border-emerald-500/25 bg-linear-to-br from-emerald-500/10 via-card to-card p-3.5 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted-foreground">Invoiced (LKR)</p>
                            <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                              <Banknote className="size-3.5" />
                            </span>
                          </div>
                          <p
                            className="mt-1 text-xl font-bold tracking-tight tabular-nums text-foreground"
                            title={`LKR ${invoiced}`}
                          >
                            {formatCompactMoney(invoiced)}
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                            <span>
                              Cash:{' '}
                              <strong className="text-foreground tabular-nums" title={`LKR ${cash}`}>
                                {formatCompactMoney(cash)}
                              </strong>
                            </span>
                            <span>
                              Card:{' '}
                              <strong className="text-foreground tabular-nums" title={`LKR ${card}`}>
                                {formatCompactMoney(card)}
                              </strong>
                            </span>
                            <span>
                              Bank:{' '}
                              <strong className="text-foreground tabular-nums" title={`LKR ${bank}`}>
                                {formatCompactMoney(bank)}
                              </strong>
                            </span>
                          </div>
                        </div>

                        <div className="rounded-xl border border-sky-500/25 bg-linear-to-br from-sky-500/10 via-card to-card p-3.5 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted-foreground">
                              Doctor Consultation Fee (LKR)
                            </p>
                            <span className="flex size-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
                              <Stethoscope className="size-3.5" />
                            </span>
                          </div>
                          <p
                            className="mt-1 text-xl font-bold tracking-tight tabular-nums text-foreground"
                            title={`LKR ${docFee}`}
                          >
                            {formatCompactMoney(docFee)}
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                            <span>
                              Clinic:{' '}
                              <strong className="text-foreground tabular-nums" title={`LKR ${clinicFee}`}>
                                {formatCompactMoney(clinicFee)}
                              </strong>
                            </span>
                            <span>
                              Additional:{' '}
                              <strong className="text-foreground tabular-nums" title={`LKR ${additionalFee}`}>
                                {formatCompactMoney(additionalFee)}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                ) : category === 'session-collections' ? (
                  (() => {
                    const byLabel = new Map(shownReport.summary.map((item) => [item.label, item.value]));
                    const sessionsCount = byLabel.get('Sessions') ?? '0';
                    const invoiced = byLabel.get('Invoiced (LKR)') ?? '0.00';
                    const cash = byLabel.get('Cash (LKR)') ?? '0.00';
                    const card = byLabel.get('Card (LKR)') ?? '0.00';
                    const bank = byLabel.get('Bank transfers (LKR)') ?? '0.00';
                    const totalCollections = byLabel.get('Total collections (LKR)') ?? '0.00';

                    return (
                      <div className="grid grid-cols-1 gap-3 border-b border-border/50 px-6 pb-4 md:grid-cols-3">
                        <div className="rounded-xl border border-teal-500/25 bg-linear-to-br from-teal-500/10 via-card to-card p-3.5 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted-foreground">Sessions</p>
                            <span className="flex size-7 items-center justify-center rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-400">
                              <CalendarDays className="size-3.5" />
                            </span>
                          </div>
                          <p className="mt-1 text-xl font-bold tracking-tight tabular-nums text-foreground">
                            {sessionsCount}
                          </p>
                        </div>

                        <div className="rounded-xl border border-emerald-500/25 bg-linear-to-br from-emerald-500/10 via-card to-card p-3.5 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted-foreground">Invoiced (LKR)</p>
                            <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                              <Banknote className="size-3.5" />
                            </span>
                          </div>
                          <p
                            className="mt-1 text-xl font-bold tracking-tight tabular-nums text-foreground"
                            title={`LKR ${invoiced}`}
                          >
                            {formatCompactMoney(invoiced)}
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                            <span>
                              Cash:{' '}
                              <strong className="text-foreground tabular-nums" title={`LKR ${cash}`}>
                                {formatCompactMoney(cash)}
                              </strong>
                            </span>
                            <span>
                              Card:{' '}
                              <strong className="text-foreground tabular-nums" title={`LKR ${card}`}>
                                {formatCompactMoney(card)}
                              </strong>
                            </span>
                            <span>
                              Bank:{' '}
                              <strong className="text-foreground tabular-nums" title={`LKR ${bank}`}>
                                {formatCompactMoney(bank)}
                              </strong>
                            </span>
                          </div>
                        </div>

                        <div className="rounded-xl border border-indigo-500/25 bg-linear-to-br from-indigo-500/10 via-card to-card p-3.5 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted-foreground">
                              Total collections (LKR)
                            </p>
                            <span className="flex size-7 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                              <Coins className="size-3.5" />
                            </span>
                          </div>
                          <p
                            className="mt-1 text-xl font-bold tracking-tight tabular-nums text-foreground"
                            title={`LKR ${totalCollections}`}
                          >
                            {formatCompactMoney(totalCollections)}
                          </p>
                        </div>
                      </div>
                    );
                  })()
                ) : category === 'invoices' ? (
                  (() => {
                    const byLabel = new Map(shownReport.summary.map((item) => [item.label, item.value]));
                    const totalInvoices = byLabel.get('Invoices') ?? '0';
                    const issued = byLabel.get('Issued') ?? '0';
                    const drafts = byLabel.get('Drafts') ?? '0';
                    const issuedTotal = byLabel.get('Issued total (LKR)') ?? '0.00';
                    const paid = byLabel.get('Paid (LKR)') ?? '0.00';
                    const outstanding = byLabel.get('Outstanding (LKR)') ?? '0.00';
                    const draftsTotal = shownReport.rows.reduce((sum, r) => {
                      if (r.status !== 'DRAFT') return sum;
                      const amt = parseFloat(String(r.total ?? '0'));
                      return sum + (Number.isFinite(amt) ? amt : 0);
                    }, 0);
                    const totalOutstanding = (parseFloat(outstanding) || 0) + draftsTotal;
                    const combinedTotal = (parseFloat(issuedTotal) || 0) + draftsTotal;

                    return (
                      <div className="grid grid-cols-1 gap-3 border-b border-border/50 px-6 pb-4 md:grid-cols-2">
                        <div className="rounded-xl border border-indigo-500/25 bg-linear-to-br from-indigo-500/10 via-card to-card p-3.5 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted-foreground">Total Invoices</p>
                            <span className="flex size-7 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                              <FileText className="size-3.5" />
                            </span>
                          </div>
                          <p className="mt-1 text-xl font-bold tracking-tight tabular-nums text-foreground">
                            {totalInvoices}
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                            <span>
                              Issued:{' '}
                              <strong className="text-foreground tabular-nums">{issued}</strong>
                            </span>
                            <span>
                              Drafts:{' '}
                              <strong className="text-foreground tabular-nums">{drafts}</strong>
                            </span>
                          </div>
                        </div>

                        <div className="rounded-xl border border-emerald-500/25 bg-linear-to-br from-emerald-500/10 via-card to-card p-3.5 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted-foreground">Invoice Total (LKR)</p>
                            <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                              <Coins className="size-3.5" />
                            </span>
                          </div>
                          <p
                            className="mt-1 text-xl font-bold tracking-tight tabular-nums text-foreground"
                            title={`LKR ${combinedTotal.toFixed(2)}`}
                          >
                            {formatCompactMoney(combinedTotal)}
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                            <span>
                              Paid:{' '}
                              <strong className="text-foreground tabular-nums" title={`LKR ${paid}`}>
                                {formatCompactMoney(paid)}
                              </strong>
                            </span>
                            <span>
                              Outstanding:{' '}
                              <strong
                                className={cn(
                                  'tabular-nums',
                                  totalOutstanding > 0
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-foreground',
                                )}
                                title={`LKR ${totalOutstanding.toFixed(2)}`}
                              >
                                {formatCompactMoney(totalOutstanding)}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                ) : category === 'appointments' ? (
                  (() => {
                    const byLabel = new Map(shownReport.summary.map((item) => [item.label, item.value]));
                    const totalAppts = byLabel.get('Appointments') ?? '0';
                    const confirmed = byLabel.get('Confirmed') ?? '0';
                    const checkedIn = byLabel.get('Checked in') ?? '0';
                    const completed = byLabel.get('Completed consultations') ?? '0';
                    const cancelled = byLabel.get('Cancelled') ?? '0';
                    const rescheduled = byLabel.get('Rescheduled') ?? '0';
                    const changesTotal = (Number(cancelled) || 0) + (Number(rescheduled) || 0);

                    return (
                      <div className="grid grid-cols-1 gap-3 border-b border-border/50 px-6 pb-4 md:grid-cols-2">
                        <div className="rounded-xl border border-teal-500/25 bg-linear-to-br from-teal-500/10 via-card to-card p-3.5 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted-foreground">Total Appointments</p>
                            <span className="flex size-7 items-center justify-center rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-400">
                              <CalendarDays className="size-3.5" />
                            </span>
                          </div>
                          <p className="mt-1 text-xl font-bold tracking-tight tabular-nums text-foreground">
                            {totalAppts}
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                            <span>
                              Confirmed:{' '}
                              <strong className="text-foreground tabular-nums">{confirmed}</strong>
                            </span>
                            <span>
                              Checked in:{' '}
                              <strong className="text-foreground tabular-nums">{checkedIn}</strong>
                            </span>
                            <span>
                              Completed:{' '}
                              <strong className="text-foreground tabular-nums">{completed}</strong>
                            </span>
                          </div>
                        </div>

                        <div className="rounded-xl border border-amber-500/25 bg-linear-to-br from-amber-500/10 via-card to-card p-3.5 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted-foreground">
                              Cancelled &amp; Rescheduled
                            </p>
                            <span className="flex size-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
                              <AlertTriangle className="size-3.5" />
                            </span>
                          </div>
                          <p className="mt-1 text-xl font-bold tracking-tight tabular-nums text-foreground">
                            {changesTotal}
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                            <span>
                              Cancelled:{' '}
                              <strong className="text-foreground tabular-nums">{cancelled}</strong>
                            </span>
                            <span>
                              Rescheduled:{' '}
                              <strong className="text-foreground tabular-nums">{rescheduled}</strong>
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                ) : category === 'doctors' ? (
                  (() => {
                    const byLabel = new Map(shownReport.summary.map((item) => [item.label, item.value]));
                    const doctorsCount = byLabel.get('Doctors') ?? '0';
                    const sessionsCount = byLabel.get('Sessions') ?? '0';
                    const appointmentsCount = byLabel.get('Appointments') ?? '0';
                    const completedCount = byLabel.get('Completed consultations') ?? '0';
                    const invoiced = byLabel.get('Invoiced (LKR)') ?? '0.00';
                    const docFee = byLabel.get('Doctor Consultation Fee (LKR)') ?? '0.00';

                    return (
                      <div className="grid grid-cols-1 gap-3 border-b border-border/50 px-6 pb-4 md:grid-cols-2">
                        <div className="rounded-xl border border-sky-500/25 bg-linear-to-br from-sky-500/10 via-card to-card p-3.5 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted-foreground">Doctors</p>
                            <span className="flex size-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
                              <Stethoscope className="size-3.5" />
                            </span>
                          </div>
                          <p className="mt-1 text-xl font-bold tracking-tight tabular-nums text-foreground">
                            {doctorsCount}
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                            <span>
                              Sessions:{' '}
                              <strong className="text-foreground tabular-nums">{sessionsCount}</strong>
                            </span>
                            <span>
                              Appointments:{' '}
                              <strong className="text-foreground tabular-nums">{appointmentsCount}</strong>
                            </span>
                            <span>
                              Completed:{' '}
                              <strong className="text-foreground tabular-nums">{completedCount}</strong>
                            </span>
                          </div>
                        </div>

                        <div className="rounded-xl border border-emerald-500/25 bg-linear-to-br from-emerald-500/10 via-card to-card p-3.5 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted-foreground">Invoiced (LKR)</p>
                            <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                              <Banknote className="size-3.5" />
                            </span>
                          </div>
                          <p
                            className="mt-1 text-xl font-bold tracking-tight tabular-nums text-foreground"
                            title={`LKR ${invoiced}`}
                          >
                            {formatCompactMoney(invoiced)}
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                            <span>
                              Doctor Consultation Fee:{' '}
                              <strong className="text-foreground tabular-nums" title={`LKR ${docFee}`}>
                                {formatCompactMoney(docFee)}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                ) : category === 'patients' ? (
                  (() => {
                    const byLabel = new Map(shownReport.summary.map((item) => [item.label, item.value]));
                    const patientsCount = byLabel.get('Patients') ?? '0';
                    const newRegs = byLabel.get('New registrations') ?? '0';
                    const appointmentsCount = byLabel.get('Appointments') ?? '0';
                    const invoiced = byLabel.get('Invoiced (LKR)') ?? '0.00';

                    return (
                      <div className="grid grid-cols-1 gap-3 border-b border-border/50 px-6 pb-4 md:grid-cols-2">
                        <div className="rounded-xl border border-teal-500/25 bg-linear-to-br from-teal-500/10 via-card to-card p-3.5 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted-foreground">Patients</p>
                            <span className="flex size-7 items-center justify-center rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-400">
                              <Users className="size-3.5" />
                            </span>
                          </div>
                          <p className="mt-1 text-xl font-bold tracking-tight tabular-nums text-foreground">
                            {patientsCount}
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                            <span>
                              New registrations:{' '}
                              <strong className="text-foreground tabular-nums">{newRegs}</strong>
                            </span>
                            <span>
                              Appointments:{' '}
                              <strong className="text-foreground tabular-nums">{appointmentsCount}</strong>
                            </span>
                          </div>
                        </div>

                        <div className="rounded-xl border border-emerald-500/25 bg-linear-to-br from-emerald-500/10 via-card to-card p-3.5 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted-foreground">Invoiced (LKR)</p>
                            <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                              <Banknote className="size-3.5" />
                            </span>
                          </div>
                          <p
                            className="mt-1 text-xl font-bold tracking-tight tabular-nums text-foreground"
                            title={`LKR ${invoiced}`}
                          >
                            {formatCompactMoney(invoiced)}
                          </p>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="grid grid-cols-2 gap-3 border-b border-border/50 px-6 pb-4 sm:grid-cols-3 xl:grid-cols-4">
                    {shownReport.summary
                      .filter((item) => item.label !== 'Net collections (LKR)')
                      .map((item) => {
                      const formattedValue = item.value.startsWith('LKR ')
                        ? `LKR ${formatCompactMoney(item.value.slice(4))}`
                        : item.label.includes('(LKR)')
                          ? formatCompactMoney(item.value)
                          : item.value;
                      return (
                        <div key={item.label} className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                          <p className="text-xs text-muted-foreground">{item.label}</p>
                          <p className="text-sm font-semibold tabular-nums text-foreground" title={item.value}>
                            {formattedValue}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : null}
              {/* contain:inline-size keeps wide reports scrolling inside the card instead of widening the page */}
              <div className="overflow-x-auto [contain:inline-size]">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      {(shownReport?.columns ?? []).map((column, colIndex) => {
                        const sticky = getStickyColumnProps(category, colIndex);
                        const isAltCol = colIndex % 2 === 1;
                        const isMoneyHead = column.align === 'right' && column.label.includes('(LKR)');
                        const isCompactHead =
                          column.key === 'sessions' ||
                          column.key === 'invoices' ||
                          column.key === 'specialization';
                        return (
                          <TableHead
                            key={column.key}
                            style={sticky?.style}
                            className={cn(
                              'h-auto min-h-12 py-2.5 align-top whitespace-normal leading-tight text-[11px] font-semibold tracking-wider text-muted-foreground uppercase',
                              isMoneyHead ? 'min-w-[96px] px-3 text-right' : 'px-2',
                              isCompactHead && 'max-w-[105px]',
                              column.align === 'right' && !isMoneyHead ? 'text-right' : undefined,
                              !sticky && (isAltCol ? 'bg-muted' : 'bg-muted/35'),
                              sticky && 'sticky z-20 overflow-hidden bg-muted',
                              sticky?.isLastSticky && 'border-r border-border shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]',
                            )}
                          >
                            {renderColumnHeader(column.label)}
                          </TableHead>
                        );
                      })}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!shownReport ? (
                      <TableRow>
                        <TableCell className="py-12 text-center text-muted-foreground">
                          <SearchX className="mx-auto mb-2 size-6 opacity-30" />
                          <p className="text-sm font-medium">
                            {loading ? 'Loading report…' : 'No report loaded'}
                          </p>
                        </TableCell>
                      </TableRow>
                    ) : shownReport.rows.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={shownReport.columns.length}
                          className="py-12 text-center text-muted-foreground"
                        >
                          <SearchX className="mx-auto mb-2 size-6 opacity-30" />
                          <p className="text-sm font-medium">No records for this period</p>
                          <p className="mt-0.5 text-xs">Try selecting a different date range.</p>
                        </TableCell>
                      </TableRow>
                    ) : (
                      shownReport.rows.slice(offset, offset + limit).map((row, index) => (
                        <TableRow key={index} className="group">
                          {shownReport.columns.map((column, colIndex) => {
                            const sticky = getStickyColumnProps(category, colIndex);
                            const stickyClass = sticky
                              ? cn(
                                'sticky z-10 overflow-hidden bg-card group-hover:bg-muted',
                                sticky.isLastSticky &&
                                'border-r border-border shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]',
                              )
                              : undefined;
                            if (category === 'doctors' && column.key === 'payment_status') {
                              const isPaid = row.payment_status === 'PAID';
                              const doctorId = row.doctor_id ? String(row.doctor_id) : '';
                              return (
                                <TableCell
                                  key={column.key}
                                  style={sticky?.style}
                                  className={cn('py-3 whitespace-nowrap', stickyClass)}
                                >
                                  <div className="flex items-center gap-2">
                                    <Badge tone={isPaid ? 'active' : 'pending'}>
                                      {isPaid ? 'Paid' : 'Unpaid'}
                                    </Badge>
                                    {!isPaid && doctorId ? (
                                      <Button
                                        type="button"
                                        size="xs"
                                        variant="outline"
                                        disabled={markingDoctorId === doctorId}
                                        onClick={() => setConfirmPayRow(row)}
                                        className="cursor-pointer gap-1"
                                      >
                                        <CheckCircle2 className="size-3" />
                                        {markingDoctorId === doctorId ? 'Saving…' : 'Mark as Paid'}
                                      </Button>
                                    ) : null}
                                  </div>
                                </TableCell>
                              );
                            }
                            const rawVal = row[column.key];
                            const cellText = rawVal ?? '';
                            const strVal = String(cellText);
                            const isBadgeCol =
                              column.key === 'status' ||
                              column.key === 'queue_state' ||
                              column.key === 'new_patient';
                            const isMonoId = MONO_ID_KEYS.has(column.key);
                            const isPrimaryName = PRIMARY_NAME_KEYS.has(column.key);
                            const isMoneyCol = column.align === 'right' && column.label.includes('(LKR)');
                            const isZeroMoney = isMoneyCol && (strVal === '0.00' || strVal === '0');
                            const isDateCol = column.key.includes('date') || /^\d{4}-\d{2}-\d{2}$/.test(strVal.trim());
                            const timeRangeNode = renderTimeRangeValue(strVal);
                            const displayText = isMoneyCol
                              ? formatTableMoney(strVal)
                              : isDateCol && strVal
                                ? formatReportDate(strVal)
                                : cellText;

                            const content =
                              isBadgeCol && strVal ? (
                                <Badge tone={getStatusBadgeTone(strVal)}>{strVal}</Badge>
                              ) : timeRangeNode ? (
                                timeRangeNode
                              ) : sticky ? (
                                <div className="truncate">{displayText}</div>
                              ) : (
                                displayText
                              );

                            return (
                              <TableCell
                                key={column.key}
                                style={sticky?.style}
                                title={sticky ? strVal : undefined}
                                className={cn(
                                  'py-2.5 text-xs',
                                  isMoneyCol ? 'min-w-[96px] px-3' : 'px-2',
                                  column.key === 'specialization' && 'max-w-[110px]',
                                  !sticky && colIndex % 2 === 1 && 'bg-muted/65',
                                  isMoneyCol || isMonoId || isBadgeCol || isDateCol
                                    ? 'whitespace-nowrap'
                                    : 'whitespace-normal leading-snug',
                                  column.align === 'right' && 'text-right tabular-nums',
                                  isMonoId && 'tabular-nums text-xs font-medium text-foreground',
                                  isPrimaryName && 'font-medium text-foreground',
                                  isMoneyCol &&
                                    (isZeroMoney
                                      ? 'tabular-nums text-xs text-muted-foreground'
                                      : 'tabular-nums text-xs font-semibold text-foreground'),
                                  stickyClass,
                                )}
                              >
                                {content}
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
              {shownReport && shownReport.rows.length > 0 ? (
                <div className="border-t border-border/70 bg-muted/20 px-4 py-3">
                  <TablePagination
                    total={shownReport.rows.length}
                    limit={limit}
                    offset={offset}
                    pageSizeOptions={[10, 20, 30, 50]}
                    onPageChange={setOffset}
                    onLimitChange={(newLimit) => {
                      setLimit(newLimit);
                      setOffset(0);
                    }}
                    disabled={loading}
                  />
                </div>
              ) : null}
              {shownReport && shownReport.truncated ? (
                <p className="border-t border-border/50 px-6 py-4 text-sm text-muted-foreground">
                  This period has more than 5,000 records; narrow the date range to include everything.
                </p>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      {/* Mark as Paid Confirmation Dialog */}
      <Dialog
        open={Boolean(confirmPayRow)}
        onOpenChange={(open) => {
          if (!open && !markingDoctorId) setConfirmPayRow(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="size-5 text-primary" />
              Confirm Payment Payout
            </DialogTitle>
            <DialogDescription>
              Mark doctor consultation fee as paid for this period?
            </DialogDescription>
          </DialogHeader>
          {confirmPayRow ? (
            <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Doctor</span>
                <span className="font-semibold text-foreground">
                  {String(confirmPayRow.doctor ?? '—')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Period</span>
                <span className="font-medium text-foreground tabular-nums">
                  {shownReport?.from ? formatReportDate(shownReport.from) : ''} to{' '}
                  {shownReport?.to ? formatReportDate(shownReport.to) : ''}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                <span className="text-muted-foreground">Consultation Fee</span>
                <span className="font-bold text-foreground tabular-nums">
                  LKR {String(confirmPayRow.consultation_fee ?? '0.00')}
                </span>
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={Boolean(markingDoctorId)}
              onClick={() => setConfirmPayRow(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={Boolean(markingDoctorId)}
              onClick={() => {
                if (confirmPayRow) void handleMarkDoctorPaid(confirmPayRow);
              }}
              className="gap-1.5 text-white! hover:text-white!"
            >
              <CheckCircle2 className="size-4" />
              {markingDoctorId ? 'Saving…' : 'Confirm Mark as Paid'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
