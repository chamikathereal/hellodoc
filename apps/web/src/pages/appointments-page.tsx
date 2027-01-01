import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AppointmentBookingDialog,
  type AppointmentBookingDefaults,
} from '@/components/appointment-booking-dialog';
import { CalendarClock, CalendarDays, CheckCircle2, Eye, Plus, Search, XCircle } from 'lucide-react';
import { ResetButton, TableActionButton } from '@/components/action-buttons';
import { DoctorAvatar } from '@/components/doctor-avatar';
import { PatientAvatar } from '@/components/patient-avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { Input } from '@/components/ui/input';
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
import { clinicTodayIso } from '@/features/sessions/utils/session-formatters';
import { cn } from '@/lib/utils';
import { api, ApiError } from '@/lib/api';
import type { Appointment, Doctor } from '@/lib/clinic-types';
import { appointmentDisplayStatus, appointmentDisplayStatusTone } from '@/lib/clinic-types';

function formatTimeRange(startAt: string | null, endAt: string | null) {
  if (!startAt || !endAt) return '—';
  const opts: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hour12: true };
  return `${new Date(startAt).toLocaleTimeString('en-US', opts)} – ${new Date(endAt).toLocaleTimeString('en-US', opts)}`;
}

type AppointmentStatusFilter =
  | 'ALL'
  | 'CONFIRMED'
  | 'CHECKED_IN'
  | 'CALLED'
  | 'IN_SERVICE'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'RESCHEDULED';

const CONFIRMED_DISPLAY_STATUS_MAP: Partial<Record<AppointmentStatusFilter, string>> = {
  CONFIRMED: 'CONFIRMED',
  CHECKED_IN: 'CHECKED IN',
  CALLED: 'CALLED',
  IN_SERVICE: 'IN SERVICE',
  COMPLETED: 'COMPLETED',
};

export function AppointmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const today = useMemo(() => clinicTodayIso(), []);
  const [items, setItems] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [total, setTotal] = useState(0);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [doctorId, setDoctorId] = useState('');
  const [status, setStatus] = useState<AppointmentStatusFilter>('CONFIRMED');
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState<{
    from: string;
    to: string;
    doctorId: string;
    status: AppointmentStatusFilter;
    q: string;
  }>({ from: today, to: today, doctorId: '', status: 'CONFIRMED', q: '' });
  const [offset, setOffset] = useState(0);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bookOpen, setBookOpen] = useState(false);
  const [bookDefaults, setBookDefaults] = useState<AppointmentBookingDefaults>({});
  const [counts, setCounts] = useState<{
    all: number;
    confirmed: number;
    rescheduled: number;
    cancelled: number;
  } | null>(null);

  const openBook = useCallback((defaults: AppointmentBookingDefaults = {}) => {
    setBookDefaults(defaults);
    setBookOpen(true);
  }, []);

  const closeBook = useCallback(
    (open: boolean) => {
      setBookOpen(open);
      if (!open) {
        setBookDefaults({});
        const next = new URLSearchParams(searchParams);
        next.delete('create');
        next.delete('patientId');
        next.delete('doctorId');
        next.delete('sessionId');
        setSearchParams(next, { replace: true });
      }
    },
    [searchParams, setSearchParams],
  );

  useEffect(() => {
    if (searchParams.get('create') !== '1') return;
    openBook({
      patientId: searchParams.get('patientId') ?? undefined,
      doctorId: searchParams.get('doctorId') ?? undefined,
      sessionId: searchParams.get('sessionId') ?? undefined,
    });
  }, [searchParams, openBook]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const targetDisplayStatus = CONFIRMED_DISPLAY_STATUS_MAP[applied.status];
      if (targetDisplayStatus) {
        const allConfirmed: Appointment[] = [];
        for (let page = 0; page < 10; page += 1) {
          const params = new URLSearchParams({
            limit: '100',
            offset: String(page * 100),
            status: 'CONFIRMED',
            from: applied.from,
            to: applied.to,
          });
          if (applied.doctorId) params.set('doctorId', applied.doctorId);
          if (applied.q.trim()) params.set('q', applied.q.trim());
          const data = await api<{ items: Appointment[]; total: number }>(
            `/clinic/appointments?${params}`,
          );
          allConfirmed.push(...data.items);
          if (data.items.length < 100) break;
        }
        const filtered = allConfirmed.filter(
          (item) => appointmentDisplayStatus(item) === targetDisplayStatus,
        );
        setItems(filtered.slice(offset, offset + limit));
        setTotal(filtered.length);
      } else {
        const params = new URLSearchParams({
          limit: String(limit),
          offset: String(offset),
          status: applied.status,
          from: applied.from,
          to: applied.to,
        });
        if (applied.doctorId) params.set('doctorId', applied.doctorId);
        if (applied.q.trim()) params.set('q', applied.q.trim());
        const data = await api<{ items: Appointment[]; total: number }>(
          `/clinic/appointments?${params}`,
        );
        setItems(data.items);
        setTotal(data.total);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load appointments');
    } finally {
      setLoading(false);
    }
  }, [applied, limit, offset]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadCounts = useCallback(async () => {
    try {
      const base = new URLSearchParams({
        limit: '1',
        from: applied.from,
        to: applied.to,
      });
      if (applied.doctorId) base.set('doctorId', applied.doctorId);
      const makeParams = (s: 'ALL' | 'CONFIRMED' | 'RESCHEDULED' | 'CANCELLED') => {
        const p = new URLSearchParams(base);
        p.set('status', s);
        return p.toString();
      };
      const [allRes, confirmedRes, rescheduledRes, cancelledRes] = await Promise.all([
        api<{ total: number }>(`/clinic/appointments?${makeParams('ALL')}`, { toast: false }),
        api<{ total: number }>(`/clinic/appointments?${makeParams('CONFIRMED')}`, { toast: false }),
        api<{ total: number }>(`/clinic/appointments?${makeParams('RESCHEDULED')}`, { toast: false }),
        api<{ total: number }>(`/clinic/appointments?${makeParams('CANCELLED')}`, { toast: false }),
      ]);
      setCounts({
        all: allRes.total,
        confirmed: confirmedRes.total,
        rescheduled: rescheduledRes.total,
        cancelled: cancelledRes.total,
      });
    } catch {
      // Non-critical summary counts
    }
  }, [applied.doctorId, applied.from, applied.to]);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  useEffect(() => {
    api<{ items: Doctor[] }>('/clinic/doctors?status=ACTIVE&limit=100', { toast: false })
      .then((data) => setDoctors(data.items))
      .catch(() => setDoctors([]));
  }, []);


  useEffect(() => {
    setOffset(0);
    setApplied((prev) => {
      if (
        prev.from === from &&
        prev.to === to &&
        prev.doctorId === doctorId &&
        prev.status === status
      ) {
        return prev;
      }
      return { ...prev, from, to, doctorId, status };
    });
  }, [from, to, doctorId, status]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setOffset(0);
      setApplied((prev) => (prev.q === q ? prev : { ...prev, q }));
    }, 250);
    return () => window.clearTimeout(handle);
  }, [q]);

  const rangeHint =
    applied.from === today && applied.to === today
      ? 'Scheduled for today'
      : 'In selected date range';

  const kpiCards = [
    {
      icon: CalendarDays,
      hero: true,
      filterStatus: 'ALL' as const,
      iconClass: 'border border-white/25 bg-white/15 text-white backdrop-blur-md',
      label: 'Total Appointments',
      value: counts?.all,
      hint: rangeHint,
    },
    {
      icon: CheckCircle2,
      hero: false,
      filterStatus: 'CONFIRMED' as const,
      iconClass: 'text-emerald-600 dark:text-emerald-400',
      label: 'Confirmed',
      value: counts?.confirmed,
      hint: 'Active bookings',
    },
    {
      icon: CalendarClock,
      hero: false,
      filterStatus: 'RESCHEDULED' as const,
      iconClass: 'text-amber-600 dark:text-amber-400',
      label: 'Rescheduled',
      value: counts?.rescheduled,
      hint: 'Moved to another slot',
    },
    {
      icon: XCircle,
      hero: false,
      filterStatus: 'CANCELLED' as const,
      iconClass: 'text-rose-600 dark:text-rose-400',
      label: 'Cancelled',
      value: counts?.cancelled,
      hint: 'Cancelled bookings',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl md:text-3xl">Appointments</h1>
          <p className="mt-0.5 hidden text-sm text-muted-foreground sm:block">
            Book patients into consultation sessions and manage queue numbers.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => openBook()}
          className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm transition-colors hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
        >
          <Plus className="size-4" />
          Book Appointment
        </Button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const isActive = status === card.filterStatus;
          return (
            <Card
              key={card.label}
              role="button"
              tabIndex={0}
              aria-pressed={isActive}
              title="Click to filter"
              onClick={() => {
                setStatus(card.filterStatus);
                setOffset(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setStatus(card.filterStatus);
                  setOffset(0);
                }
              }}
              className={cn(
                card.hero
                  ? 'rounded-3xl border ring-1 ring-white/35 backdrop-blur-xl transition-all duration-200'
                  : LIQUID_GLASS_CARD,
                'cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
                isActive && !card.hero && 'border-[var(--doctor-accent,#2563EB)]/45 ring-2 ring-[var(--doctor-accent,#2563EB)]/25',
                isActive && card.hero && 'ring-2 ring-white/50',
              )}
              style={
                card.hero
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
                    card.hero
                      ? 'flex size-10 shrink-0 items-center justify-center rounded-full'
                      : cn(GLASS_ICON_CIRCLE, 'size-10'),
                    card.iconClass,
                  )}
                >
                  <Icon className="size-5" />
                </div>
                <div className="min-w-0">
                  <p
                    className={cn(
                      'truncate text-[11px] font-semibold uppercase tracking-wider sm:text-xs',
                      card.hero ? 'text-white/85' : 'text-muted-foreground',
                    )}
                  >
                    {card.label}
                  </p>
                  {typeof card.value === 'number' ? (
                    <p
                      className={cn(
                        'mt-0.5 text-2xl font-bold tracking-tight tabular-nums',
                        card.hero ? 'text-white' : 'text-foreground',
                      )}
                    >
                      {card.value.toLocaleString()}
                    </p>
                  ) : (
                    <Skeleton className={cn('mt-1 h-7 w-14', card.hero && 'bg-white/25')} />
                  )}
                  <p
                    className={cn(
                      'mt-0.5 truncate text-[11px]',
                      card.hero ? 'text-white/80' : 'text-muted-foreground',
                    )}
                  >
                    {card.hint}
                  </p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
        <CardHeader className="gap-4 border-b border-white/60 pb-4 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className={GLASS_ICON_CIRCLE}>
              <CalendarDays className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold">Appointment directory</CardTitle>
              <CardDescription className="text-xs">
                Filter by date range, doctor, status, or search by patient and booking reference.
              </CardDescription>
            </div>
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end">
            <div className="min-w-56">
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Date Range
              </label>
              <DateRangePicker
                value={{ from, to }}
                align="start"
                className="w-full"
                triggerClassName="rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                onChange={(next) => {
                  setFrom(next.from);
                  setTo(next.to);
                }}
              />
            </div>
            <div className="min-w-44">
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Doctor
              </label>
              <Select
                value={doctorId || 'ALL'}
                onValueChange={(val) => setDoctorId(val === 'ALL' ? '' : val)}
              >
                <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55">
                  <SelectValue placeholder="All doctors" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/90 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
                  <SelectItem value="ALL" className="rounded-xl">All doctors</SelectItem>
                  {doctors.map((d) => (
                    <SelectItem key={d.id} value={d.id} className="rounded-xl">
                      {d.displayName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-40">
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Status
              </label>
              <Select
                value={status}
                onValueChange={(val) => setStatus(val as AppointmentStatusFilter)}
              >
                <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/90 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
                  <SelectItem value="CONFIRMED" className="rounded-xl">Confirmed</SelectItem>
                  <SelectItem value="CHECKED_IN" className="rounded-xl">Checked In</SelectItem>
                  <SelectItem value="CALLED" className="rounded-xl">Called</SelectItem>
                  <SelectItem value="IN_SERVICE" className="rounded-xl">In Service</SelectItem>
                  <SelectItem value="COMPLETED" className="rounded-xl">Completed</SelectItem>
                  <SelectItem value="CANCELLED" className="rounded-xl">Cancelled</SelectItem>
                  <SelectItem value="RESCHEDULED" className="rounded-xl">Rescheduled</SelectItem>
                  <SelectItem value="ALL" className="rounded-xl">All</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="relative flex-1 lg:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search patient / booking ref"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="h-9 rounded-full border-white/80 bg-white/70 pl-9 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
              />
            </div>
            <ResetButton
              className="h-9 rounded-full border-white/80 bg-white/65 px-3.5 backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
              onClick={() => {
                setFrom(today);
                setTo(today);
                setDoctorId('');
                setStatus('CONFIRMED');
                setQ('');
                setOffset(0);
                setApplied({ from: today, to: today, doctorId: '', status: 'CONFIRMED', q: '' });
              }}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading && items.length === 0 ? (
            <div className="space-y-3 p-6">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : null}
          {error ? (
            <div className="space-y-2 p-6">
              <p className="text-sm text-destructive">{error}</p>
              <Button type="button" variant="secondary" onClick={() => void load()}>
                Retry
              </Button>
            </div>
          ) : null}
          {!loading && !error && items.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <div className={GLASS_ICON_CIRCLE}>
                <CalendarDays className="size-4 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-foreground">No appointments found</p>
              <p className="text-xs text-muted-foreground">
                Try adjusting your date range, doctor, or status filter.
              </p>
              <div className="mt-1 flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 cursor-pointer rounded-full border-white/80 bg-white/70 px-3.5 text-xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  onClick={() => {
                    setFrom(today);
                    setTo(today);
                    setDoctorId('');
                    setStatus('CONFIRMED');
                    setQ('');
                    setOffset(0);
                    setApplied({ from: today, to: today, doctorId: '', status: 'CONFIRMED', q: '' });
                  }}
                >
                  Reset filters
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-8 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-3.5 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                  onClick={() => openBook()}
                >
                  Book appointment
                </Button>
              </div>
            </div>
          ) : null}
          {items.length > 0 ? (
            <div
              className={cn(
                'transition-opacity duration-150',
                loading && 'pointer-events-none opacity-60',
              )}
            >
              <Table>
                <TableHeader>
                  <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                    <TableHead className="h-10 py-2 pl-6 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Queue
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Patient
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Doctor
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Date
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Session
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Source
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Status
                    </TableHead>
                    <TableHead className="h-10 py-2 pr-6 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow
                      key={item.id}
                      className="border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                    >
                      <TableCell className="py-2.5 pl-6 font-mono font-semibold tracking-wide">
                        {item.queueDisplay}
                      </TableCell>
                      <TableCell className="py-2.5">
                        <div className="flex items-center gap-2.5">
                          <PatientAvatar
                            patientId={item.patientId}
                            displayName={item.patientFullName ?? 'Patient'}
                            size="sm"
                            className="shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-medium text-foreground">{item.patientFullName}</div>
                            <div className="font-mono text-xs text-muted-foreground">{item.patientNumber}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="py-2.5">
                        {item.doctorId ? (
                          <div className="flex items-center gap-2">
                            <DoctorAvatar
                              doctorId={item.doctorId}
                              displayName={item.doctorDisplayName ?? 'Doctor'}
                              size="sm"
                              className="shrink-0"
                            />
                            <span>{item.doctorDisplayName ?? '—'}</span>
                          </div>
                        ) : (
                          (item.doctorDisplayName ?? '—')
                        )}
                      </TableCell>
                      <TableCell className="py-2.5">{item.localDate ?? '—'}</TableCell>
                      <TableCell className="py-2.5 text-sm">
                        {formatTimeRange(item.startAt, item.endAt)}
                      </TableCell>
                      <TableCell className="py-2.5">{item.bookingSource}</TableCell>
                      <TableCell className="py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={appointmentDisplayStatusTone(item)} className="rounded-full px-2.5 py-0.5">
                            {appointmentDisplayStatus(item)}
                          </Badge>
                          {item.rescheduledFromId && item.status !== 'RESCHEDULED' ? (
                            <Badge tone="pending" className="rounded-full px-2.5 py-0.5">Rescheduled</Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="py-2.5 pr-6 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <TableActionButton asChild label={`View appointment ${item.queueDisplay}`} className="rounded-full">
                            <Link to={`/appointments/${item.id}`}>
                              <Eye className="size-3.5" />
                            </Link>
                          </TableActionButton>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="border-t border-white/50 bg-white/30 px-4 py-3 dark:border-white/10 dark:bg-white/[0.02]">
                <TablePagination
                  variant="compact"
                  total={total}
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
            </div>
          ) : null}
        </CardContent>
      </Card>

      <AppointmentBookingDialog
        open={bookOpen}
        onOpenChange={closeBook}
        defaults={bookDefaults}
        onBooked={() => {
          void load();
          void loadCounts();
        }}
      />
    </div>
  );
}
