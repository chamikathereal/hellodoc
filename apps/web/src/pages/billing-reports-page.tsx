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
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { exportReport, type ExportableReport, type ExportFormat } from '@/features/billing/report-export';
import { DoctorPayoutDialog } from '@/features/finance/doctor-payout-dialog';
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

const CATEGORIES: Array<{
  id: Category;
  label: string;
  description: string;
  managerOnly: boolean;
  icon: typeof Coins;
}> = [
  {
    id: 'collections',
    label: 'Collections',
    description: 'Confirmed receipts and balances for the selected date range.',
    managerOnly: false,
    icon: Coins,
  },
  {
    id: 'doctor-revenue',
    label: 'Doctor revenue',
    description: 'Invoiced amounts, payment breakdown, and service-wise revenue per doctor.',
    managerOnly: true,
    icon: Banknote,
  },
  {
    id: 'session-collections',
    label: 'Session collections',
    description: 'Session-wise revenue, cash, card, bank transfers and net collections for each consultation session.',
    managerOnly: true,
    icon: Landmark,
  },
  {
    id: 'invoices',
    label: 'Invoices',
    description: 'Every invoice in the period with totals, payments, credits and balances.',
    managerOnly: false,
    icon: FileText,
  },
  {
    id: 'appointments',
    label: 'Appointments',
    description: 'Appointment details by session date: doctor, patient, queue number and status.',
    managerOnly: true,
    icon: CalendarDays,
  },
  {
    id: 'doctors',
    label: 'Doctors',
    description: 'Sessions, appointments, completed consultations and invoiced amounts per doctor.',
    managerOnly: true,
    icon: Stethoscope,
  },
  {
    id: 'patients',
    label: 'Patients',
    description: 'Patients seen or registered in the period, with visit counts and invoiced amounts.',
    managerOnly: true,
    icon: Users,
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
  const [markingDoctorId] = useState<string | null>(null);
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
        onValueChange={(next) => {
          const nextCat = next as Category;
          setCategory(nextCat);
          void load(nextCat);
        }}
      >
        <TabsList className="flex h-auto flex-wrap justify-start gap-2.5 border-0 bg-transparent p-0">
          {categories.map((c) => {
            const Icon = c.icon;
            return (
              <TabsTrigger
                key={c.id}
                value={c.id}
                className="h-9 flex-none cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
              >
                <Icon className="size-3.5" />
                {c.label}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>

      {category !== 'collections' && shownReport ? (() => {
        const byLabel = new Map(shownReport.summary.map((item) => [item.label, item.value]));

        type ReportKpi = {
          label: string;
          value: string;
          title?: string;
          icon: typeof Banknote;
          hero?: boolean;
          tint?: string;
          iconColor?: string;
          meta?: Array<{ label: string; value: string; title?: string; accent?: string }>;
        };

        let kpis: ReportKpi[] = [];
        if (category === 'doctor-revenue') {
          const invoiced = byLabel.get('Invoiced (LKR)') ?? '0.00';
          const cash = byLabel.get('Cash (LKR)') ?? '0.00';
          const card = byLabel.get('Card (LKR)') ?? '0.00';
          const bank = byLabel.get('Bank transfers (LKR)') ?? '0.00';
          const docFee = byLabel.get('Doctor Consultation Fee (LKR)') ?? '0.00';
          const clinicFee = byLabel.get('Clinic / Facility Fee (LKR)') ?? '0.00';
          const additionalFee = byLabel.get('Additional Services Fee (LKR)') ?? '0.00';
          kpis = [
            {
              label: 'Invoiced (LKR)',
              value: formatCompactMoney(invoiced),
              title: `LKR ${invoiced}`,
              icon: Banknote,
              hero: true,
              meta: [
                { label: 'Cash', value: formatCompactMoney(cash), title: `LKR ${cash}` },
                { label: 'Card', value: formatCompactMoney(card), title: `LKR ${card}` },
                { label: 'Bank', value: formatCompactMoney(bank), title: `LKR ${bank}` },
              ],
            },
            {
              label: 'Doctor Consultation Fee (LKR)',
              value: formatCompactMoney(docFee),
              title: `LKR ${docFee}`,
              icon: Stethoscope,
              tint: 'border-emerald-500/25 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08]',
              iconColor: 'text-emerald-600 dark:text-emerald-400',
              meta: [
                { label: 'Clinic', value: formatCompactMoney(clinicFee), title: `LKR ${clinicFee}` },
                { label: 'Additional', value: formatCompactMoney(additionalFee), title: `LKR ${additionalFee}` },
              ],
            },
          ];
        } else if (category === 'session-collections') {
          const sessionsCount = byLabel.get('Sessions') ?? '0';
          const invoiced = byLabel.get('Invoiced (LKR)') ?? '0.00';
          const cash = byLabel.get('Cash (LKR)') ?? '0.00';
          const card = byLabel.get('Card (LKR)') ?? '0.00';
          const bank = byLabel.get('Bank transfers (LKR)') ?? '0.00';
          const totalCollections = byLabel.get('Total collections (LKR)') ?? '0.00';
          kpis = [
            {
              label: 'Total collections (LKR)',
              value: formatCompactMoney(totalCollections),
              title: `LKR ${totalCollections}`,
              icon: Coins,
              hero: true,
              meta: [{ label: 'Sessions', value: sessionsCount }],
            },
            {
              label: 'Invoiced (LKR)',
              value: formatCompactMoney(invoiced),
              title: `LKR ${invoiced}`,
              icon: Banknote,
              tint: 'border-emerald-500/25 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08]',
              iconColor: 'text-emerald-600 dark:text-emerald-400',
              meta: [
                { label: 'Cash', value: formatCompactMoney(cash), title: `LKR ${cash}` },
                { label: 'Card', value: formatCompactMoney(card), title: `LKR ${card}` },
                { label: 'Bank', value: formatCompactMoney(bank), title: `LKR ${bank}` },
              ],
            },
            {
              label: 'Sessions',
              value: sessionsCount,
              icon: CalendarDays,
              tint: 'border-violet-500/25 bg-violet-500/[0.06] dark:bg-violet-500/[0.08]',
              iconColor: 'text-violet-600 dark:text-violet-400',
              meta: [{ label: 'In selected period', value: '' }],
            },
          ];
        } else if (category === 'invoices') {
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
          kpis = [
            {
              label: 'Invoice Total (LKR)',
              value: formatCompactMoney(combinedTotal),
              title: `LKR ${combinedTotal.toFixed(2)}`,
              icon: Coins,
              hero: true,
              meta: [
                { label: 'Paid', value: formatCompactMoney(paid), title: `LKR ${paid}` },
                {
                  label: 'Outstanding',
                  value: formatCompactMoney(totalOutstanding),
                  title: `LKR ${totalOutstanding.toFixed(2)}`,
                },
              ],
            },
            {
              label: 'Total Invoices',
              value: totalInvoices,
              icon: FileText,
              tint: 'border-emerald-500/25 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08]',
              iconColor: 'text-emerald-600 dark:text-emerald-400',
              meta: [
                { label: 'Issued', value: issued },
                { label: 'Drafts', value: drafts },
              ],
            },
          ];
        } else if (category === 'appointments') {
          const totalAppts = byLabel.get('Appointments') ?? '0';
          const confirmed = byLabel.get('Confirmed') ?? '0';
          const checkedIn = byLabel.get('Checked in') ?? '0';
          const completed = byLabel.get('Completed consultations') ?? '0';
          const cancelled = byLabel.get('Cancelled') ?? '0';
          const rescheduled = byLabel.get('Rescheduled') ?? '0';
          const changesTotal = (Number(cancelled) || 0) + (Number(rescheduled) || 0);
          kpis = [
            {
              label: 'Total Appointments',
              value: totalAppts,
              icon: CalendarDays,
              hero: true,
              meta: [
                { label: 'Confirmed', value: confirmed },
                { label: 'Checked in', value: checkedIn },
                { label: 'Completed', value: completed },
              ],
            },
            {
              label: 'Cancelled & Rescheduled',
              value: String(changesTotal),
              icon: AlertTriangle,
              tint: 'border-amber-500/25 bg-amber-500/[0.06] dark:bg-amber-500/[0.08]',
              iconColor: 'text-amber-600 dark:text-amber-400',
              meta: [
                { label: 'Cancelled', value: cancelled },
                { label: 'Rescheduled', value: rescheduled },
              ],
            },
          ];
        } else if (category === 'doctors') {
          const doctorsCount = byLabel.get('Doctors') ?? '0';
          const sessionsCount = byLabel.get('Sessions') ?? '0';
          const appointmentsCount = byLabel.get('Appointments') ?? '0';
          const completedCount = byLabel.get('Completed consultations') ?? '0';
          const invoiced = byLabel.get('Invoiced (LKR)') ?? '0.00';
          const docFee = byLabel.get('Doctor Consultation Fee (LKR)') ?? '0.00';
          kpis = [
            {
              label: 'Doctors',
              value: doctorsCount,
              icon: Stethoscope,
              hero: true,
              meta: [
                { label: 'Sessions', value: sessionsCount },
                { label: 'Appointments', value: appointmentsCount },
                { label: 'Completed', value: completedCount },
              ],
            },
            {
              label: 'Invoiced (LKR)',
              value: formatCompactMoney(invoiced),
              title: `LKR ${invoiced}`,
              icon: Banknote,
              tint: 'border-emerald-500/25 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08]',
              iconColor: 'text-emerald-600 dark:text-emerald-400',
              meta: [
                {
                  label: 'Doctor Consultation Fee',
                  value: formatCompactMoney(docFee),
                  title: `LKR ${docFee}`,
                },
              ],
            },
          ];
        } else if (category === 'patients') {
          const patientsCount = byLabel.get('Patients') ?? '0';
          const newRegs = byLabel.get('New registrations') ?? '0';
          const appointmentsCount = byLabel.get('Appointments') ?? '0';
          const invoiced = byLabel.get('Invoiced (LKR)') ?? '0.00';
          kpis = [
            {
              label: 'Patients',
              value: patientsCount,
              icon: Users,
              hero: true,
              meta: [
                { label: 'New registrations', value: newRegs },
                { label: 'Appointments', value: appointmentsCount },
              ],
            },
            {
              label: 'Invoiced (LKR)',
              value: formatCompactMoney(invoiced),
              title: `LKR ${invoiced}`,
              icon: Banknote,
              tint: 'border-emerald-500/25 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08]',
              iconColor: 'text-emerald-600 dark:text-emerald-400',
              meta: [{ label: 'Total billed in period', value: '' }],
            },
          ];
        }

        if (kpis.length === 0) return null;
        return (
          <div
            className={cn(
              'grid grid-cols-1 gap-3 sm:gap-4',
              kpis.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2',
            )}
          >
            {kpis.map((kpi) => {
              const Icon = kpi.icon;
              return (
                <Card
                  key={kpi.label}
                  className={cn(
                    kpi.hero
                      ? 'rounded-3xl border ring-1 ring-white/35 backdrop-blur-xl transition-all duration-200'
                      : cn(LIQUID_GLASS_CARD, kpi.tint),
                  )}
                  style={
                    kpi.hero
                      ? {
                          background: 'var(--doctor-hero-soft-bg)',
                          borderColor: 'var(--doctor-hero-soft-border)',
                          boxShadow: 'var(--doctor-hero-soft-shadow)',
                          color: 'var(--doctor-hero-fg, #FFFFFF)',
                        }
                      : undefined
                  }
                >
                  <CardContent className="flex items-center gap-3.5 p-4 sm:p-5">
                    <div
                      className={cn(
                        kpi.hero
                          ? 'flex size-10 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-md'
                          : cn(GLASS_ICON_CIRCLE, 'size-10', kpi.iconColor),
                      )}
                    >
                      <Icon className="size-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          'truncate text-[11px] font-semibold uppercase tracking-wider sm:text-xs',
                          kpi.hero ? 'text-white/85' : 'text-muted-foreground',
                        )}
                      >
                        {kpi.label}
                      </p>
                      <p
                        className={cn(
                          'mt-0.5 text-2xl font-bold tracking-tight tabular-nums',
                          kpi.hero ? 'text-white' : 'text-foreground',
                        )}
                        title={kpi.title}
                      >
                        {kpi.value}
                      </p>
                      {kpi.meta && kpi.meta.length > 0 ? (
                        <div
                          className={cn(
                            'mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]',
                            kpi.hero ? 'text-white/80' : 'text-muted-foreground',
                          )}
                        >
                          {kpi.meta.map((m) => (
                            <span key={m.label} title={m.title}>
                              {m.label}
                              {m.value ? ':' : ''}{' '}
                              {m.value ? (
                                <strong
                                  className={cn(
                                    'tabular-nums',
                                    kpi.hero ? 'text-white' : 'text-foreground',
                                  )}
                                >
                                  {m.value}
                                </strong>
                              ) : null}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        );
      })() : null}

      <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
        <CardHeader className="gap-4 border-b border-white/60 pb-4 lg:flex-row lg:items-end lg:justify-between dark:border-white/10">
          <div className="flex items-start gap-3">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-10')}>
              <FileText className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            <div className="space-y-0.5">
              <CardTitle className="text-base font-semibold">
                {category === 'collections' ? 'Collections Report' : shownReport?.title ?? `${active.label} report`}
              </CardTitle>
              <CardDescription className="text-xs">{active.description}</CardDescription>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-56 space-y-1.5">
              <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Date Range
              </Label>
              <DateRangePicker
                value={{ from, to }}
                align="end"
                disabled={loading}
                triggerClassName="rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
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
                  className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                >
                  <Download className="size-4" />
                  {exporting ? 'Exporting…' : 'Export'}
                  <ChevronDown className="size-4 opacity-75" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="rounded-2xl border-white/80 bg-white/95 p-1.5 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95"
              >
                <DropdownMenuItem className="rounded-xl" onSelect={() => void runExport('pdf')}>
                  <FileText />
                  PDF
                </DropdownMenuItem>
                <DropdownMenuItem className="rounded-xl" onSelect={() => void runExport('xlsx')}>
                  <FileSpreadsheet />
                  Excel
                </DropdownMenuItem>
                <DropdownMenuItem className="rounded-xl" onSelect={() => void runExport('csv')}>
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
                  <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                    <TableHead className="h-10 py-2 pl-6 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Metric
                    </TableHead>
                    <TableHead className="h-10 py-2 pr-6 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Value
                    </TableHead>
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
                              ? 'border-white/50 bg-emerald-500/10 hover:bg-emerald-500/15 dark:border-white/10 dark:bg-emerald-500/12 dark:hover:bg-emerald-500/18'
                              : 'border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]'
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
                                  'flex size-7 shrink-0 items-center justify-center rounded-full border',
                                  isTotal
                                    ? 'border-emerald-500/25 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : isPositiveOutstanding
                                      ? 'border-amber-500/25 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                      : 'border-white/80 bg-white/70 text-muted-foreground dark:border-white/15 dark:bg-white/[0.07]',
                                )}
                              >
                                <Icon className="size-3.5" />
                              </span>
                              <span>{label}</span>
                            </div>
                          </TableCell>
                          <TableCell
                            className={cn(
                              'py-3 pr-6 text-right text-xs tabular-nums',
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
              {/* contain:inline-size keeps wide reports scrolling inside the card instead of widening the page */}
              <div className="overflow-x-auto [contain:inline-size]">
                <Table>
                  <TableHeader>
                    <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                      {(shownReport?.columns ?? []).map((column, colIndex) => {
                        const sticky = getStickyColumnProps(category, colIndex);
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
                              'h-auto min-h-11 py-2.5 align-top whitespace-normal leading-tight text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6',
                              isMoneyHead ? 'min-w-[96px] px-3 text-right' : 'px-2.5',
                              category === 'doctors' && column.key === 'payment_status' && 'min-w-[175px]',
                              isCompactHead && 'max-w-[105px]',
                              column.align === 'right' && !isMoneyHead ? 'text-right' : undefined,
                              sticky && 'sticky z-20 overflow-hidden bg-transparent',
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
                        <TableRow
                          key={index}
                          className="group border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                        >
                          {shownReport.columns.map((column, colIndex) => {
                            const sticky = getStickyColumnProps(category, colIndex);
                            const stickyClass = sticky
                              ? 'sticky z-10 overflow-hidden bg-transparent'
                              : undefined;
                            if (category === 'doctors' && column.key === 'payment_status') {
                              const isPaid = row.payment_status === 'PAID';
                              const doctorId = row.doctor_id ? String(row.doctor_id) : '';
                              return (
                                <TableCell
                                  key={column.key}
                                  style={sticky?.style}
                                  className={cn('min-w-[175px] py-3 pr-6 whitespace-nowrap', stickyClass)}
                                >
                                  <div className="flex items-center gap-2">
                                    <Badge tone={isPaid ? 'active' : 'pending'} className="rounded-full">
                                      {isPaid ? 'Paid' : 'Unpaid'}
                                    </Badge>
                                    {!isPaid && doctorId ? (
                                      <Button
                                        type="button"
                                        size="xs"
                                        variant="outline"
                                        disabled={markingDoctorId === doctorId}
                                        onClick={() => setConfirmPayRow(row)}
                                        className="cursor-pointer gap-1 rounded-full border-white/80 bg-white/75 px-2.5 dark:border-white/15 dark:bg-white/[0.06]"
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
                                <Badge tone={getStatusBadgeTone(strVal)} className="rounded-full px-2.5 py-0.5 font-medium">
                                  {strVal}
                                </Badge>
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
                                  'py-2.5 text-xs first:pl-6 last:pr-6',
                                  isMoneyCol ? 'min-w-[96px] px-3' : 'px-2.5',
                                  column.key === 'specialization' && 'max-w-[110px]',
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
                <div className="border-t border-white/50 bg-white/30 px-4 py-3 dark:border-white/10 dark:bg-white/[0.02]">
                  <TablePagination
                    variant="compact"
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

      {/* Doctor Payout Dialog (partial payouts, method, bank/cash account, history) */}
      <DoctorPayoutDialog
        open={Boolean(confirmPayRow)}
        onOpenChange={(open) => {
          if (!open && !markingDoctorId) setConfirmPayRow(null);
        }}
        doctorId={confirmPayRow?.doctor_id ? String(confirmPayRow.doctor_id) : null}
        doctorName={String(confirmPayRow?.doctor ?? '—')}
        periodFrom={shownReport?.from ?? from}
        periodTo={shownReport?.to ?? to}
        defaultAmount={String(confirmPayRow?.consultation_fee ?? '0.00')}
        onPaid={(doctorId, fullyPaid) => {
          if (fullyPaid) {
            setCategoryReport((prev) => {
              if (!prev || prev.category !== 'doctors') return prev;
              return {
                ...prev,
                rows: prev.rows.map((r) =>
                  String(r.doctor_id) === doctorId ? { ...r, payment_status: 'PAID' } : r,
                ),
              };
            });
          }
          setConfirmPayRow(null);
        }}
      />
    </div>
  );
}
