import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CheckCircle2,
  Filter,
  MessageSquare,
  Receipt,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { RefreshButton, ResetButton } from '@/components/action-buttons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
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
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';

type NotificationRow = {
  id: string;
  appointmentId: string | null;
  sessionId: string | null;
  eventType: string;
  recipientMasked: string;
  status: string;
  attempts: number;
  providerMessageId: string | null;
  providerName: string | null;
  errorCategory: string | null;
  estimatedCost: number;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  finalizedAt: string | null;
};

type NotificationDetail = NotificationRow & {
  patientId: string | null;
  maxAttempts: number;
  errorMessage: string | null;
  deliveryEvents: Array<{
    id: string;
    providerReference: string | null;
    reportedStatus: string;
    occurredAt: string | null;
    recordedAt: string;
  }>;
};

const FRIENDLY_ERROR_REASONS: Record<string, string> = {
  GATEWAY_DISABLED: 'Platform SMS gateway is disabled.',
  MISSING_API_KEY: 'SMS gateway API key is not configured.',
  SMS_DISABLED: 'SMS notifications are disabled for this clinic.',
  CLINIC_SMS_DISABLED: 'SMS notifications are disabled for this clinic.',
  EVENT_DISABLED: 'This notification event type is turned off in SMS settings.',
  DECRYPT_FAILED: 'Unable to decrypt the saved SMS payload.',
  SEND_FAILED: 'SMS provider rejected or failed to send this message.',
  INVALID_RECIPIENT: 'Recipient phone number is invalid.',
  AUTH_FAILED: 'SMS provider authentication failed (check API key).',
  RATE_LIMITED: 'SMS provider rate limit was reached.',
};

function formatColomboTime(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-US', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

type NotificationSummary = {
  totalMessages: number;
  sentCount: number;
  deliveredCount: number;
  submittedCount: number;
  failedCount: number;
  uncertainCount: number;
  skippedCount: number;
  cancelledCount: number;
  deliveryRate: number;
  totalSpendLkr: string;
  totalSavedLkr: string;
  unitPriceLkr: number;
};

type NotificationListResponse = {
  items: NotificationRow[];
  total: number;
  limit: number;
  offset: number;
  summary?: NotificationSummary;
};

const EVENT_LABELS: Record<string, string> = {
  BOOKING_CONFIRMATION: 'Booking confirmation',
  CANCELLATION: 'Cancellation alert',
  RESCHEDULE: 'Reschedule alert',
  APPROACHING_TURN: 'Approaching turn',
  SESSION_DELAY: 'Session delay alert',
  INVOICE_COMPLETED: 'Invoice completed',
};

function formatCompactCount(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (value >= 10_000) {
    return `${(value / 1_000).toFixed(value >= 100_000 ? 0 : 1).replace(/\.0$/, '')}k`;
  }
  return value.toLocaleString();
}

function getStatusBadge(status: string) {
  switch (status) {
    case 'DELIVERED':
      return (
        <Badge tone="active" className="gap-1.5 rounded-full border border-emerald-500/30 px-2.5 py-0.5 font-medium">
          <span className="size-1.5 rounded-full bg-emerald-500" />
          DELIVERED
        </Badge>
      );
    case 'SUBMITTED':
      return (
        <Badge className="gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/15 px-2.5 py-0.5 font-medium text-sky-700 dark:text-sky-300">
          <span className="size-1.5 rounded-full bg-sky-500" />
          SUBMITTED
        </Badge>
      );
    case 'SKIPPED':
      return (
        <Badge tone="suspended" className="gap-1.5 rounded-full border border-dashed border-border px-2.5 py-0.5 font-medium">
          <span className="size-1.5 rounded-full bg-slate-400" />
          SKIPPED
        </Badge>
      );
    case 'FAILED':
      return (
        <Badge tone="failed" className="gap-1.5 rounded-full border border-destructive/30 px-2.5 py-0.5 font-medium">
          <span className="size-1.5 rounded-full bg-rose-500" />
          FAILED
        </Badge>
      );
    case 'UNCERTAIN':
      return (
        <Badge tone="pending" className="gap-1.5 rounded-full border border-amber-500/30 px-2.5 py-0.5 font-medium">
          <span className="size-1.5 rounded-full bg-amber-500" />
          UNCERTAIN
        </Badge>
      );
    case 'CANCELLED':
      return (
        <Badge tone="suspended" className="gap-1.5 rounded-full border border-border px-2.5 py-0.5 font-medium">
          <span className="size-1.5 rounded-full bg-slate-400" />
          CANCELLED
        </Badge>
      );
    default:
      return <Badge className="rounded-full px-2.5 py-0.5 font-medium">{status}</Badge>;
  }
}

export function NotificationsPage() {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [summary, setSummary] = useState<NotificationSummary | null>(null);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(20);
  const [offset, setOffset] = useState(0);

  // Filters
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [status, setStatus] = useState('');
  const [eventType, setEventType] = useState('');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Details dialog state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<NotificationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const openDetails = useCallback(async (id: string) => {
    setSelectedId(id);
    setDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const data = await api<NotificationDetail>(`/clinic/notifications/${id}`, { toast: false });
      setDetail(data);
    } catch (err) {
      setDetailError(err instanceof ApiError ? err.message : 'Failed to load SMS details');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const handleResetFilters = () => {
    setFromDate('');
    setToDate('');
    setStatus('');
    setEventType('');
    setOffset(0);
  };

  const load = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const params = new URLSearchParams({
          limit: String(limit),
          offset: String(offset),
        });
        if (status) params.set('status', status);
        if (eventType) params.set('eventType', eventType);
        if (fromDate) params.set('from', fromDate);
        if (toDate) params.set('to', toDate);

        const data = await api<NotificationListResponse>(`/clinic/notifications?${params}`);
        setItems(data.items ?? []);
        setTotal(data.total ?? 0);
        if (!status && data.summary) {
          setSummary(data.summary);
        }
        setError(null);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Failed to load notifications');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [limit, offset, status, eventType, fromDate, toDate],
  );

  const loadSummary = useCallback(async () => {
    try {
      const params = new URLSearchParams({ limit: '1', offset: '0' });
      if (eventType) params.set('eventType', eventType);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      const data = await api<NotificationListResponse>(`/clinic/notifications?${params}`, {
        toast: false,
      });
      if (data.summary) {
        setSummary(data.summary);
      }
    } catch {
      // Non-critical summary refresh
    }
  }, [eventType, fromDate, toDate]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (status) {
      void loadSummary();
    }
  }, [status, loadSummary]);

  const handleRetry = useCallback(async () => {
    if (!selectedId) return;
    setRetrying(true);
    try {
      const updated = await api<NotificationDetail>(`/clinic/notifications/${selectedId}/retry`, {
        method: 'POST',
        json: {},
      });
      setDetail(updated);
      notify.success('SMS queued for retry');
      void load(true);
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Failed to retry SMS');
    } finally {
      setRetrying(false);
    }
  }, [selectedId, load]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl md:text-3xl">
            SMS history &amp; spend
          </h1>
          <p className="mt-0.5 hidden text-sm text-muted-foreground sm:block">
            Track SMS expenditure, delivery reliability, and patient notifications in real time.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <RefreshButton
            disabled={loading}
            refreshing={refreshing}
            className="rounded-full border-white/80 bg-white/70 px-3.5 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
            onClick={() => {
              void load(true);
              if (status) void loadSummary();
            }}
          />
          <Button
            asChild
            size="sm"
            className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]! shadow-sm transition-colors hover:bg-[var(--doctor-accent-hover,#1D4ED8)] hover:text-white!"
          >
            <Link to="/settings/notifications">
              <Settings className="size-3.5" />
              Notification settings
            </Link>
          </Button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {/* Card 1: Total Spent (Hero) */}
        <Card
          role="button"
          tabIndex={0}
          aria-pressed={status === ''}
          title="Click to show all statuses"
          onClick={() => {
            setStatus('');
            setOffset(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setStatus('');
              setOffset(0);
            }
          }}
          className={cn(
            'cursor-pointer rounded-3xl border ring-1 ring-white/35 backdrop-blur-xl transition-all duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
            status === '' && 'ring-2 ring-white/50',
          )}
          style={{
            background: 'var(--doctor-hero-soft-bg)',
            borderColor: 'var(--doctor-hero-soft-border)',
            boxShadow: 'var(--doctor-hero-soft-shadow)',
            color: 'var(--doctor-hero-fg, #FFFFFF)',
          }}
        >
          <CardContent className="flex items-center gap-3.5 p-4 sm:p-5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 backdrop-blur-md">
              <Receipt className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider opacity-85 sm:text-xs">
                Total SMS Spend
              </p>
              {loading && !summary ? (
                <Skeleton className="mt-1 h-7 w-24 bg-white/25" />
              ) : (
                <p className="mt-0.5 truncate text-2xl font-bold tracking-tight tabular-nums">
                  LKR {summary?.totalSpendLkr ?? '0.00'}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] opacity-80">
                <span className="font-semibold">
                  {summary?.sentCount ?? 0} billable SMS
                </span>{' '}
                (@ LKR {(summary?.unitPriceLkr ?? 0.6).toFixed(2)})
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Dispatched Messages */}
        <Card className={LIQUID_GLASS_CARD}>
          <CardContent className="flex items-center gap-3.5 p-4 sm:p-5">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-10 text-[var(--doctor-accent-2-text,#0284C7)]')}>
              <Send className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
                Dispatched Volume
              </p>
              {loading && !summary ? (
                <Skeleton className="mt-1 h-7 w-14" />
              ) : (
                <p className="mt-0.5 truncate text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {(summary?.sentCount ?? 0).toLocaleString()}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                <span className="font-medium text-sky-600 dark:text-sky-400">
                  {summary?.deliveryRate ?? 100}%
                </span>{' '}
                delivered successfully
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Delivery Performance */}
        <Card
          className={cn(
            LIQUID_GLASS_CARD,
            (status === 'DELIVERED' || status === 'SUBMITTED' || status === 'FAILED') &&
              'border-[var(--doctor-accent,#2563EB)]/45 ring-2 ring-[var(--doctor-accent,#2563EB)]/25',
          )}
        >
          <CardContent className="flex items-center gap-2.5 p-3.5 sm:p-4">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-9 text-emerald-600 dark:text-emerald-400')}>
              <CheckCircle2 className="size-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
                Delivery Status
              </p>
              {loading && !summary ? (
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  <Skeleton className="h-10 w-full rounded-xl" />
                  <Skeleton className="h-10 w-full rounded-xl" />
                  <Skeleton className="h-10 w-full rounded-xl" />
                </div>
              ) : (
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {[
                    {
                      key: 'DELIVERED',
                      label: 'Delivered',
                      value: summary?.deliveredCount ?? 0,
                      accent: 'text-emerald-600 dark:text-emerald-400',
                    },
                    {
                      key: 'SUBMITTED',
                      label: 'Transit',
                      value: summary?.submittedCount ?? 0,
                      accent: 'text-sky-600 dark:text-sky-400',
                    },
                    {
                      key: 'FAILED',
                      label: 'Failed',
                      value: summary?.failedCount ?? 0,
                      accent: 'text-rose-600 dark:text-rose-400',
                    },
                  ].map((item) => {
                    const active = status === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        title={`${item.value.toLocaleString()} ${item.label.toLowerCase()} — Click to filter`}
                        aria-pressed={active}
                        onClick={() => {
                          setStatus(active ? '' : item.key);
                          setOffset(0);
                        }}
                        className={cn(
                          'min-w-0 cursor-pointer rounded-xl bg-white/45 px-2 py-1.5 text-left transition-colors hover:bg-white/80 dark:bg-white/[0.04] dark:hover:bg-white/[0.08]',
                          active && 'bg-white/90 ring-1 ring-[var(--doctor-accent,#2563EB)]/35 dark:bg-white/10',
                        )}
                      >
                        <p className={cn('truncate text-base font-bold leading-tight tabular-nums', item.accent)}>
                          {formatCompactCount(item.value)}
                        </p>
                        <p className="mt-0.5 truncate text-[10px] font-medium text-muted-foreground">
                          {item.label}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Card 4: Cost Saved */}
        <Card
          role="button"
          tabIndex={0}
          aria-pressed={status === 'SKIPPED'}
          title="Click to filter"
          onClick={() => {
            setStatus(status === 'SKIPPED' ? '' : 'SKIPPED');
            setOffset(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setStatus(status === 'SKIPPED' ? '' : 'SKIPPED');
              setOffset(0);
            }
          }}
          className={cn(
            LIQUID_GLASS_CARD,
            'cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
            status === 'SKIPPED' && 'border-[var(--doctor-accent,#2563EB)]/45 ring-2 ring-[var(--doctor-accent,#2563EB)]/25',
          )}
        >
          <CardContent className="flex items-center gap-3.5 p-4 sm:p-5">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-10 text-amber-600 dark:text-amber-400')}>
              <ShieldCheck className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
                Cost Saved / Avoided
              </p>
              {loading && !summary ? (
                <Skeleton className="mt-1 h-7 w-24" />
              ) : (
                <p className="mt-0.5 truncate text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  LKR {summary?.totalSavedLkr ?? '0.00'}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                <span className="font-medium text-amber-600 dark:text-amber-400">
                  {summary?.skippedCount ?? 0} notifications
                </span>{' '}
                skipped
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter & Data Management Section */}
      <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
        <CardHeader className="gap-4 border-b border-white/60 pb-4 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className={GLASS_ICON_CIRCLE}>
              <MessageSquare className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold">Notification log</CardTitle>
              <CardDescription className="text-xs">
                Filter by date range, delivery status, or notification event.
              </CardDescription>
            </div>
          </div>

          {/* Granular Filter Row: Date Range Picker + Status + Event + Reset */}
          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Date Range (Sri Lanka)
              </label>
              <DateRangePicker
                value={{ from: fromDate, to: toDate }}
                align="start"
                className="w-full"
                triggerClassName="rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                onChange={(next) => {
                  setFromDate(next.from);
                  setToDate(next.to);
                  setOffset(0);
                }}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Status
              </label>
              <Select
                value={status || 'ALL'}
                onValueChange={(value) => {
                  setStatus(value === 'ALL' ? '' : value);
                  setOffset(0);
                }}
              >
                <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/90 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
                  <SelectItem value="ALL" className="rounded-xl">All statuses</SelectItem>
                  <SelectItem value="DELIVERED" className="rounded-xl">DELIVERED (Successful)</SelectItem>
                  <SelectItem value="SUBMITTED" className="rounded-xl">SUBMITTED (In-transit)</SelectItem>
                  <SelectItem value="SKIPPED" className="rounded-xl">SKIPPED (Free)</SelectItem>
                  <SelectItem value="FAILED" className="rounded-xl">FAILED</SelectItem>
                  <SelectItem value="UNCERTAIN" className="rounded-xl">UNCERTAIN</SelectItem>
                  <SelectItem value="PENDING" className="rounded-xl">PENDING</SelectItem>
                  <SelectItem value="CANCELLED" className="rounded-xl">CANCELLED</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Notification Event
              </label>
              <Select
                value={eventType || 'ALL'}
                onValueChange={(value) => {
                  setEventType(value === 'ALL' ? '' : value);
                  setOffset(0);
                }}
              >
                <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55">
                  <SelectValue placeholder="All notification types" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/90 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
                  <SelectItem value="ALL" className="rounded-xl">All notification types</SelectItem>
                  <SelectItem value="BOOKING_CONFIRMATION" className="rounded-xl">Booking Confirmation</SelectItem>
                  <SelectItem value="CANCELLATION" className="rounded-xl">Cancellation Alert</SelectItem>
                  <SelectItem value="RESCHEDULE" className="rounded-xl">Reschedule Alert</SelectItem>
                  <SelectItem value="APPROACHING_TURN" className="rounded-xl">Approaching Turn Alert</SelectItem>
                  <SelectItem value="SESSION_DELAY" className="rounded-xl">Session Delay Alert</SelectItem>
                  <SelectItem value="INVOICE_COMPLETED" className="rounded-xl">Invoice Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end">
              <ResetButton
                className="rounded-full border-white/80 bg-white/65 px-3.5 backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                onClick={handleResetFilters}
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

          {/* Table */}
          <div
            className={cn(
              'transition-opacity duration-150',
              loading && items.length > 0 && 'pointer-events-none opacity-60',
            )}
          >
            <Table>
              <TableHeader>
                <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                  <TableHead className="h-10 py-2 pl-6 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Event
                  </TableHead>
                  <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Recipient
                  </TableHead>
                  <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Status
                  </TableHead>
                  <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Cost (LKR)
                  </TableHead>
                  <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Attempts
                  </TableHead>
                  <TableHead className="h-10 py-2 pr-6 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Created (Asia/Colombo)
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-28 text-center text-sm text-muted-foreground">
                      <div className="flex items-center justify-center gap-2">
                        <RefreshCw className="size-4 animate-spin text-primary" />
                        <span>Loading notification records...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-32 text-center text-sm text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <Filter className="mb-0.5 size-5 text-muted-foreground/60" />
                        <p className="font-medium text-foreground">No SMS notifications found</p>
                        <p className="text-xs">Try selecting a different date range or status filter.</p>
                        {fromDate || toDate || status || eventType ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="mt-1 h-8 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-3.5 text-xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                            onClick={handleResetFilters}
                          >
                            <RotateCcw className="size-3.5" />
                            Reset filters
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((row) => (
                    <TableRow
                      key={row.id}
                      onClick={() => void openDetails(row.id)}
                      className="cursor-pointer border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                    >
                      <TableCell className="py-3 pl-6 text-sm">
                        <div className="font-medium text-foreground">
                          {EVENT_LABELS[row.eventType] ?? row.eventType}
                        </div>
                        {row.appointmentId ? (
                          <Link
                            onClick={(e) => e.stopPropagation()}
                            className="mt-1 inline-flex items-center gap-1 rounded-full border border-[var(--doctor-accent,#2563EB)]/20 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] px-2 py-0.5 text-[11px] font-medium text-[var(--doctor-accent-text,#2563EB)] transition-colors hover:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]"
                            to={`/appointments/${row.appointmentId}`}
                          >
                            Appointment
                            <ArrowUpRight className="size-3" />
                          </Link>
                        ) : null}
                      </TableCell>
                      <TableCell className="py-3 text-xs text-foreground tabular-nums">
                        {row.recipientMasked}
                      </TableCell>
                      <TableCell className="py-3">
                        <div className="flex flex-col items-start gap-1">
                          {getStatusBadge(row.status)}
                          {row.errorCategory ? (
                            <span className="text-[11px] text-muted-foreground">
                              {row.errorCategory}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="py-3 text-xs tabular-nums">
                        {row.estimatedCost > 0 ? (
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {row.estimatedCost.toFixed(2)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">0.00 (Free)</span>
                        )}
                      </TableCell>
                      <TableCell className="py-3 text-xs tabular-nums">
                        {row.attempts}
                      </TableCell>
                      <TableCell className="py-3 pr-6 text-right text-xs whitespace-nowrap text-muted-foreground">
                        {new Date(row.createdAt).toLocaleString('en-US', {
                          timeZone: 'Asia/Colombo',
                          year: 'numeric',
                          month: 'short',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                          hour12: true,
                        })}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          <div className="border-t border-white/50 bg-white/30 px-4 py-3 dark:border-white/10 dark:bg-white/[0.02]">
            <TablePagination
              variant="compact"
              total={total}
              limit={limit}
              offset={offset}
              pageSizeOptions={[10, 20, 30, 50]}
              onPageChange={(newOffset) => setOffset(newOffset)}
              onLimitChange={(newLimit) => {
                setLimit(newLimit);
                setOffset(0);
              }}
              disabled={loading}
            />
          </div>
        </CardContent>
      </Card>

      {/* SMS Details Dialog */}
      <Dialog
        open={Boolean(selectedId)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedId(null);
            setDetail(null);
            setDetailError(null);
          }
        }}
      >
        <DialogContent className="gap-5 p-6 sm:max-w-xl">
          <DialogHeader className="space-y-1.5 pr-8">
            <DialogTitle className="flex flex-wrap items-center gap-2.5">
              <span>{detail ? (EVENT_LABELS[detail.eventType] ?? detail.eventType) : 'SMS details'}</span>
              {detail ? getStatusBadge(detail.status) : null}
            </DialogTitle>
            <DialogDescription>
              Delivery metadata, provider references, and troubleshooting details.
            </DialogDescription>
          </DialogHeader>

          {detailLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <RefreshCw className="size-4 animate-spin text-primary" />
              Loading SMS details…
            </div>
          ) : detailError ? (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-xs text-destructive">
              {detailError}
            </div>
          ) : detail ? (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-border/60 bg-muted/30 p-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Recipient
                  </p>
                  <p className="font-mono text-xs text-foreground">{detail.recipientMasked}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Attempts
                  </p>
                  <p className="font-mono text-xs tabular-nums text-foreground">
                    {detail.attempts} / {detail.maxAttempts}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Provider
                  </p>
                  <p className="text-xs text-foreground">{detail.providerName ?? '—'}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Provider Message ID
                  </p>
                  <p className="break-all font-mono text-xs text-foreground">
                    {detail.providerMessageId ?? '—'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 rounded-xl border border-border/60 bg-muted/20 p-4 sm:grid-cols-3">
                <div className="space-y-1">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Created
                  </p>
                  <p className="text-xs leading-relaxed tabular-nums text-foreground">
                    {formatColomboTime(detail.createdAt)}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Submitted
                  </p>
                  <p className="text-xs leading-relaxed tabular-nums text-foreground">
                    {formatColomboTime(detail.submittedAt)}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Finalized
                  </p>
                  <p className="text-xs leading-relaxed tabular-nums text-foreground">
                    {formatColomboTime(detail.finalizedAt)}
                  </p>
                </div>
              </div>

              {detail.errorCategory || detail.errorMessage ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs">
                  <p className="font-semibold text-amber-800 dark:text-amber-300">
                    {detail.status === 'SKIPPED' ? 'Skip reason' : 'Error reason'}
                  </p>
                  <p className="mt-1 text-foreground">
                    {detail.errorMessage ||
                      (detail.errorCategory
                        ? FRIENDLY_ERROR_REASONS[detail.errorCategory]
                        : null) ||
                      'See error code below.'}
                  </p>
                  {detail.errorCategory ? (
                    <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                      Code: {detail.errorCategory}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {detail.appointmentId ||
              detail.sessionId ||
              detail.patientId ||
              detail.eventType === 'INVOICE_COMPLETED' ? (
                <div className="flex flex-wrap items-center gap-2">
                  {detail.appointmentId ? (
                    <Button asChild variant="outline" size="sm" className="h-8 rounded-full px-3.5 text-xs">
                      <Link to={`/appointments/${detail.appointmentId}`}>
                        View appointment
                        <ArrowUpRight className="ml-1 size-3" />
                      </Link>
                    </Button>
                  ) : null}
                  {detail.sessionId ? (
                    <Button asChild variant="outline" size="sm" className="h-8 rounded-full px-3.5 text-xs">
                      <Link to={`/sessions/${detail.sessionId}`}>
                        View session
                        <ArrowUpRight className="ml-1 size-3" />
                      </Link>
                    </Button>
                  ) : null}
                  {detail.patientId ? (
                    <Button asChild variant="outline" size="sm" className="h-8 rounded-full px-3.5 text-xs">
                      <Link to={`/patients/${detail.patientId}`}>
                        View patient
                        <ArrowUpRight className="ml-1 size-3" />
                      </Link>
                    </Button>
                  ) : null}
                  {detail.eventType === 'INVOICE_COMPLETED' ? (
                    <Button asChild variant="outline" size="sm" className="h-8 rounded-full px-3.5 text-xs">
                      <Link to="/billing/invoices">
                        View invoices
                        <ArrowUpRight className="ml-1 size-3" />
                      </Link>
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {detail.deliveryEvents.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Delivery events
                  </p>
                  <div className="max-h-36 divide-y divide-border/50 overflow-y-auto rounded-xl border border-border/60 bg-muted/20">
                    {detail.deliveryEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs"
                      >
                        <span className="font-medium text-foreground">{ev.reportedStatus}</span>
                        <span className="whitespace-nowrap text-muted-foreground tabular-nums">
                          {formatColomboTime(ev.occurredAt ?? ev.recordedAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <DialogFooter className="gap-2 pt-1">
            {detail?.status === 'FAILED' && detail.attempts < detail.maxAttempts ? (
              <Button
                type="button"
                size="sm"
                className="rounded-full px-4"
                disabled={retrying}
                onClick={() => void handleRetry()}
              >
                <RefreshCw className={cn('mr-1.5 size-3.5', retrying && 'animate-spin')} />
                {retrying ? 'Retrying…' : 'Retry SMS'}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full px-5"
              onClick={() => {
                setSelectedId(null);
                setDetail(null);
                setDetailError(null);
              }}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
