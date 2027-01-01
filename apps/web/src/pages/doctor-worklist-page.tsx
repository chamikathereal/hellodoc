import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileEdit,
  FileText,
  History,
  Play,
  RefreshCw,
  Search,
  Stethoscope,
  Users,
} from 'lucide-react';
import { RefreshButton } from '@/components/action-buttons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

type WorklistItem = {
  appointment_id: string;
  queue_number: number;
  appointment_status: string;
  patient_id: string;
  full_name: string;
  patient_number: string;
  sex?: string | null;
  approximate_age_years?: number | null;
  phone?: string | null;
  session_id: string;
  local_date: string;
  start_at: string;
  end_at?: string | null;
  session_status: string;
  queue_state: string | null;
  encounter_id: string | null;
  encounter_status: string | null;
};

type WorklistResponse = {
  doctorId: string;
  clinicName: string;
  items: WorklistItem[];
};

function getQueueBadge(state: string | null) {
  switch (state) {
    case 'CALLED':
      return (
        <Badge tone="pending" className="border border-amber-500/30 animate-pulse">
          CALLED
        </Badge>
      );
    case 'WAITING':
      return (
        <Badge className="border border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-300">
          WAITING
        </Badge>
      );
    case 'IN_PROGRESS':
      return (
        <Badge className="border border-purple-500/30 bg-purple-500/15 text-purple-700 dark:text-purple-300">
          IN PROGRESS
        </Badge>
      );
    case 'DONE':
      return (
        <Badge tone="active" className="border border-emerald-500/30">
          COMPLETED
        </Badge>
      );
    case 'RESERVED':
      return (
        <Badge tone="suspended" className="border border-border font-mono">
          RESERVED
        </Badge>
      );
    default:
      return (
        <Badge tone="suspended" className="border border-border">
          {state ?? 'CONFIRMED'}
        </Badge>
      );
  }
}

function getRecordBadge(status: string | null) {
  switch (status) {
    case 'SIGNED':
      return (
        <Badge tone="active" className="border border-emerald-500/30">
          SIGNED & FINAL
        </Badge>
      );
    case 'DRAFT':
      return (
        <Badge tone="pending" className="border border-amber-500/30">
          DRAFT IN PROGRESS
        </Badge>
      );
    default:
      return (
        <Badge tone="suspended" className="border border-dashed border-border text-muted-foreground">
          NOT STARTED
        </Badge>
      );
  }
}

export function DoctorWorklistPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<WorklistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Filters & Pagination
  const [search, setSearch] = useState('');
  const [filterState, setFilterState] = useState<'ALL' | 'WAITING' | 'IN_PROGRESS' | 'DONE'>('ALL');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  const load = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await api<WorklistResponse>('/doctor/worklist');
      setItems(data.items ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load doctor worklist');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Statistics
  const stats = useMemo(() => {
    const total = items.length;
    const waiting = items.filter(
      (i) => i.queue_state === 'WAITING' || i.queue_state === 'CALLED' || i.queue_state === 'RESERVED',
    ).length;
    const inProgress = items.filter(
      (i) => i.encounter_status === 'DRAFT' || i.queue_state === 'IN_PROGRESS',
    ).length;
    const completed = items.filter((i) => i.encounter_status === 'SIGNED').length;
    return { total, waiting, inProgress, completed };
  }, [items]);

  // Filtered patients
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        item.full_name.toLowerCase().includes(q) ||
        item.patient_number.toLowerCase().includes(q) ||
        (item.phone && item.phone.includes(q)) ||
        String(item.queue_number).includes(q);

      if (!matchSearch) return false;

      if (filterState === 'WAITING') {
        return (
          item.queue_state === 'WAITING' ||
          item.queue_state === 'CALLED' ||
          item.queue_state === 'RESERVED'
        );
      }
      if (filterState === 'IN_PROGRESS') {
        return item.encounter_status === 'DRAFT' || item.queue_state === 'IN_PROGRESS';
      }
      if (filterState === 'DONE') {
        return item.encounter_status === 'SIGNED' || item.queue_state === 'DONE';
      }
      return true;
    });
  }, [items, search, filterState]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const visibleItems = filteredItems.slice(startIndex, startIndex + PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, filterState, items]);

  const handleStartConsultation = async (appointmentId: string) => {
    setBusyId(appointmentId);
    setError(null);
    try {
      const created = await api<{ id: string }>('/clinic/encounters', {
        method: 'POST',
        json: { appointmentId },
      });
      navigate(`/consultations/${created.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start consultation encounter');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl md:text-3xl">
            Today&apos;s Worklist
          </h1>
          <p className="mt-0.5 hidden text-sm text-muted-foreground sm:block">
            Assigned consultation queue and clinical encounters for today.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <RefreshButton
            disabled={loading}
            refreshing={refreshing}
            onClick={() => void load(true)}
            className="h-9 cursor-pointer rounded-full border-transparent bg-[var(--doctor-accent,#2563EB)] text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]! shadow-sm transition-colors hover:bg-[var(--doctor-accent-hover,#1D4ED8)] hover:text-[var(--doctor-accent-fg,#FFFFFF)]!"
          />
        </div>
      </div>

      {/* KPI Cards Grid (4 Cards — same size and placement, frosted glass design language) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Patients (Hero Blue Frosted Card) */}
        <Card
          className="rounded-3xl border border-white/30 text-[var(--doctor-hero-fg,#FFFFFF)] ring-1 ring-white/20 backdrop-blur-xl transition-all duration-200"
          style={{
            background: 'var(--doctor-hero-bg, linear-gradient(135deg, #2563EB 0%, #2563EB 50%, #0EA5E9 100%))',
            boxShadow: 'var(--doctor-hero-shadow, 0 14px 34px rgba(37, 99, 235, 0.25))',
          }}
        >
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider opacity-85">
              Total Assigned Today
            </CardTitle>
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 backdrop-blur-md">
              <Users className="size-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tracking-tight tabular-nums">
              {stats.total}
            </div>
            <p className="mt-1 text-xs opacity-80">Scheduled patient appointments</p>
          </CardContent>
        </Card>

        {/* Waiting / Arrived */}
        <Card className={LIQUID_GLASS_CARD}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Waiting in Queue
            </CardTitle>
            <div className={GLASS_ICON_CIRCLE}>
              <Clock className="size-4 text-[var(--doctor-accent-2-text,#0284C7)]" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
              {stats.waiting}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Ready to be called into room</p>
          </CardContent>
        </Card>

        {/* In Progress */}
        <Card className={LIQUID_GLASS_CARD}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              In Consultation
            </CardTitle>
            <div className={GLASS_ICON_CIRCLE}>
              <FileEdit className="size-4 text-amber-600 dark:text-amber-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
              {stats.inProgress}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Draft clinical notes ongoing</p>
          </CardContent>
        </Card>

        {/* Completed */}
        <Card className={LIQUID_GLASS_CARD}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Signed & Finalized
            </CardTitle>
            <div className={GLASS_ICON_CIRCLE}>
              <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
              {stats.completed}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Encounters locked & prescriptions issued</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Worklist Table Section */}
      <Card className={`${LIQUID_GLASS_CARD} overflow-hidden`}>
        <CardHeader className="space-y-3 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className={GLASS_ICON_CIRCLE}>
                <Stethoscope className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
              </div>
              <div>
                <CardTitle className="text-base font-semibold">
                  Assigned Consultation Queue
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  Patients booked for your clinic sessions today.
                </p>
              </div>
            </div>

            {/* Quick Status Filters */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['ALL', 'All Patients'],
                  ['WAITING', 'Waiting'],
                  ['IN_PROGRESS', 'In Progress'],
                  ['DONE', 'Completed'],
                ] as const
              ).map(([state, label]) => (
                <Button
                  key={state}
                  type="button"
                  size="sm"
                  variant={filterState === state ? 'default' : 'outline'}
                  onClick={() => setFilterState(state)}
                  className={cn(
                    'h-8 cursor-pointer rounded-full px-3.5 text-xs font-medium transition-colors',
                    filterState === state
                      ? 'border-transparent bg-[var(--doctor-accent,#2563EB)] text-[var(--doctor-accent-fg,#FFFFFF)]! shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]'
                      : 'border-white/75 bg-white/60 backdrop-blur-md hover:bg-white/85 dark:border-white/15 dark:bg-white/[0.06]',
                  )}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by patient name, number, or phone..."
              className="h-9 rounded-full border-white/75 bg-white/65 pl-9 text-xs backdrop-blur-md dark:border-white/15 dark:bg-white/[0.06]"
            />
          </div>
        </CardHeader>

        <CardContent className="px-0 pt-0 pb-0">
          {error ? (
            <div className="mx-6 mb-4 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              {error}
            </div>
          ) : null}

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[90px] text-center">Queue #</TableHead>
                  <TableHead>Patient Details</TableHead>
                  <TableHead>Queue Status</TableHead>
                  <TableHead>Clinical Record</TableHead>
                  <TableHead>Session Time</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-32 text-center text-sm text-muted-foreground">
                      <div className="flex items-center justify-center gap-2">
                        <RefreshCw className="size-4 animate-spin text-primary" />
                        <span>Loading doctor consultation worklist...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filteredItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-36 text-center text-sm text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-1.5 py-6">
                        <Users className="size-8 text-muted-foreground/40 mb-1" />
                        <p className="font-semibold text-foreground">No patients found</p>
                        <p className="text-xs">
                          {items.length === 0
                            ? 'There are no assigned appointments scheduled for your session today.'
                            : 'No patients match your search or filter criteria.'}
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  visibleItems.map((item) => {
                    const isBusy = busyId === item.appointment_id;
                    const isHighlighted =
                      item.queue_state === 'CALLED' ||
                      item.queue_state === 'IN_PROGRESS' ||
                      item.encounter_status === 'DRAFT';
                    return (
                      <TableRow
                        key={item.appointment_id}
                        className={cn(
                          'border-border/50 transition-colors',
                          !isHighlighted && 'hover:bg-white/55 dark:hover:bg-white/[0.04]',
                        )}
                        style={
                          isHighlighted
                            ? { backgroundColor: 'var(--doctor-accent-soft, rgba(37, 99, 235, 0.08))' }
                            : undefined
                        }
                      >
                        {/* Column 1: Queue # */}
                        <TableCell className="text-center font-mono">
                          <span
                            className="inline-flex items-center justify-center rounded-xl px-2.5 py-1 text-sm font-bold tabular-nums"
                            style={{
                              backgroundColor: 'var(--doctor-accent-soft, rgba(37, 99, 235, 0.12))',
                              color: 'var(--doctor-accent, #1D4ED8)',
                            }}
                          >
                            #{String(item.queue_number).padStart(3, '0')}
                          </span>
                        </TableCell>

                        {/* Column 2: Patient Info */}
                        <TableCell>
                          <div className="space-y-0.5">
                            <div className="font-semibold text-sm text-foreground flex items-center gap-2">
                              <span>{item.full_name}</span>
                              {item.sex ? (
                                <Badge tone="suspended" className="text-[10px] uppercase font-mono px-1 py-0">
                                  {item.sex}
                                </Badge>
                              ) : null}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground font-mono">
                              <span>{item.patient_number}</span>
                              {item.approximate_age_years ? (
                                <span>· {item.approximate_age_years} yrs</span>
                              ) : null}
                              {item.phone ? <span>· {item.phone}</span> : null}
                            </div>
                          </div>
                        </TableCell>

                        {/* Column 3: Queue State */}
                        <TableCell>{getQueueBadge(item.queue_state)}</TableCell>

                        {/* Column 4: Clinical Record Status */}
                        <TableCell>{getRecordBadge(item.encounter_status)}</TableCell>

                        {/* Column 5: Session Time */}
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {new Date(item.start_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: true,
                          })}
                        </TableCell>

                        {/* Column 6: Actions */}
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            {item.encounter_id ? (
                              <Button
                                asChild
                                size="sm"
                                variant={item.encounter_status === 'SIGNED' ? 'outline' : 'default'}
                                className={cn(
                                  'h-8 cursor-pointer gap-1.5 rounded-full px-3.5 text-xs',
                                  item.encounter_status === 'SIGNED'
                                    ? 'border-white/75 bg-white/65 backdrop-blur-md dark:border-white/15 dark:bg-white/[0.06]'
                                    : 'bg-[var(--doctor-accent,#2563EB)] text-[var(--doctor-accent-fg,#FFFFFF)]! hover:bg-[var(--doctor-accent-hover,#1D4ED8)]',
                                )}
                              >
                                <Link to={`/consultations/${item.encounter_id}`}>
                                  {item.encounter_status === 'SIGNED' ? (
                                    <>
                                      <FileText className="size-3.5" />
                                      Review Record
                                    </>
                                  ) : (
                                    <>
                                      <FileEdit className="size-3.5" />
                                      Continue Consultation
                                    </>
                                  )}
                                </Link>
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => void handleStartConsultation(item.appointment_id)}
                                className="h-8 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3.5 text-xs font-medium text-[var(--doctor-accent-fg,#FFFFFF)]! shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                              >
                                <Play className="size-3.5 fill-current" />
                                {isBusy ? 'Opening...' : 'Start Consultation'}
                              </Button>
                            )}

                            {/* Link to patient clinical record history */}
                            <Button
                              asChild
                              size="sm"
                              variant="ghost"
                              className="h-8 rounded-full text-xs text-muted-foreground hover:text-foreground"
                              title="View Patient Medical History"
                            >
                              <Link to={`/patients/${item.patient_id}`}>
                                <History className="size-3.5" />
                              </Link>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
          {totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-border/50 px-6 py-3 text-xs text-muted-foreground">
              <span className="tabular-nums">
                Showing {startIndex + 1}–{Math.min(startIndex + PAGE_SIZE, filteredItems.length)} of{' '}
                {filteredItems.length}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 cursor-pointer rounded-full px-2.5 text-xs"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="size-3.5" />
                  Prev
                </Button>
                <span className="px-1.5 font-medium text-foreground tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 cursor-pointer rounded-full px-2.5 text-xs"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
