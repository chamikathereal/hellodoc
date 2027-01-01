import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  Filter,
  LayoutGrid,
  List,
  Plus,
  Power,
  RotateCcw,
  Search,
  UserRound,
  XCircle,
} from 'lucide-react';
import { TableActionButton } from '@/components/action-buttons';
import { ConfirmActionDialog } from '@/components/confirm-action-dialog';
import { DoctorDeactivateDialog } from '@/components/doctor-deactivate-dialog';
import { DoctorFormDialog } from '@/components/doctor-form-dialog';
import { DoctorAvatar } from '@/components/doctor-avatar';
import { DoctorsSummaryCards } from '@/components/doctors-summary-cards';
import { HelloDocPatternOverlay } from '@/components/hellodoc-pattern-overlay';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
import {
  GLASS_ICON_CIRCLE,
  LIQUID_GLASS_CARD,
  LIQUID_GLASS_SUBCARD,
} from '@/features/dashboard/glass';
import { api, ApiError } from '@/lib/api';
import type { Doctor } from '@/lib/clinic-types';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';

type DoctorStatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

export function DoctorsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState<Doctor[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<{ all: number; active: number; inactive: number } | null>(null);
  const [limit, setLimit] = useState(10);
  const [offset, setOffset] = useState(0);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<DoctorStatusFilter>('ACTIVE');
  const [specializationFilter, setSpecializationFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deactivating, setDeactivating] = useState<Doctor | null>(null);
  const [reactivating, setReactivating] = useState<Doctor | null>(null);
  const [summaryKey, setSummaryKey] = useState(0);

  const openCreate = useCallback(() => {
    setFormOpen(true);
  }, []);

  const closeForm = useCallback(
    (open: boolean) => {
      setFormOpen(open);
      if (!open) {
        const next = new URLSearchParams(searchParams);
        next.delete('create');
        setSearchParams(next, { replace: true });
      }
    },
    [searchParams, setSearchParams],
  );

  useEffect(() => {
    if (searchParams.get('create') === '1') {
      openCreate();
    }
  }, [searchParams, openCreate]);

  const loadCounts = useCallback(async () => {
    try {
      const [allRes, activeRes, inactiveRes] = await Promise.all([
        api<{ total: number }>('/clinic/doctors?status=ALL&limit=1', { toast: false }),
        api<{ total: number }>('/clinic/doctors?status=ACTIVE&limit=1', { toast: false }),
        api<{ total: number }>('/clinic/doctors?status=INACTIVE&limit=1', { toast: false }),
      ]);
      setCounts({
        all: allRes.total,
        active: activeRes.total,
        inactive: inactiveRes.total,
      });
    } catch {
      // Non-blocking count badges
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        status,
        limit: String(limit),
        offset: String(offset),
      });
      if (q.trim()) params.set('q', q.trim());
      const data = await api<{ items: Doctor[]; total: number }>(`/clinic/doctors?${params}`);
      setItems(data.items);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load doctors');
    } finally {
      setLoading(false);
    }
  }, [status, limit, offset, q]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts, summaryKey]);

  const specializationOptions = useMemo(() => {
    const set = new Set<string>();
    for (const d of items) {
      if (d.specialization?.trim()) set.add(d.specialization.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const visibleItems = useMemo(() => {
    if (specializationFilter === 'ALL') return items;
    return items.filter((d) => d.specialization?.trim() === specializationFilter);
  }, [items, specializationFilter]);

  const statusTabs: { value: DoctorStatusFilter; label: string; count?: number }[] = [
    { value: 'ALL', label: 'All doctors', count: counts?.all },
    { value: 'ACTIVE', label: 'Active', count: counts?.active },
    { value: 'INACTIVE', label: 'Inactive', count: counts?.inactive },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl md:text-3xl">
            Doctors
          </h1>
          <p className="mt-0.5 hidden text-sm text-muted-foreground sm:block">
            Manage clinic doctor profiles and availability.
          </p>
        </div>
        <Button
          type="button"
          onClick={openCreate}
          className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm transition-colors hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
        >
          <Plus className="size-4" />
          Add Doctor
        </Button>
      </div>

      {/* 4 Summary KPI Cards */}
      <DoctorsSummaryCards refreshKey={summaryKey} />

      {/* Doctor Directory Card */}
      <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
        <CardHeader className="gap-4 border-b border-white/60 pb-0 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className={GLASS_ICON_CIRCLE}>
              <UserRound className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold">Doctor directory</CardTitle>
              <CardDescription className="text-xs">
                Search and manage registered doctors.
              </CardDescription>
            </div>
          </div>

          {/* Status Tabs + Search & Specialization Filter */}
          <div className="flex flex-col gap-3 pb-4 pt-1 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {statusTabs.map((tab) => {
                const active = status === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => {
                      setStatus(tab.value);
                      setSpecializationFilter('ALL');
                      setOffset(0);
                    }}
                    className={cn(
                      'cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all',
                      active
                        ? 'bg-[var(--doctor-accent,#2563EB)] text-[var(--doctor-accent-fg,#FFFFFF)] shadow-xs'
                        : 'border border-white/75 bg-white/65 text-slate-700 hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent dark:border-white/12 dark:bg-white/[0.06] dark:text-slate-200',
                    )}
                  >
                    {tab.label}
                    {typeof tab.count === 'number' ? ` (${tab.count})` : ''}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[12rem] flex-1 sm:w-64 sm:flex-none">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search doctors..."
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setOffset(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void load();
                  }}
                  className="h-9 rounded-full border-white/80 bg-white/70 pl-9 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                />
              </div>

              <Select
                value={specializationFilter}
                onValueChange={setSpecializationFilter}
              >
                <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55 sm:w-48">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Filter className="size-3.5 shrink-0 text-muted-foreground" />
                    <SelectValue placeholder="Specialization" />
                  </div>
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/90 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
                  <SelectItem value="ALL" className="rounded-xl">All specializations</SelectItem>
                  {specializationOptions.map((spec) => (
                    <SelectItem key={spec} value={spec} className="rounded-xl">
                      {spec}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {q || specializationFilter !== 'ALL' || status !== 'ACTIVE' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/65 px-3.5 backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  onClick={() => {
                    setQ('');
                    setSpecializationFilter('ALL');
                    setStatus('ACTIVE');
                    setOffset(0);
                  }}
                >
                  <RotateCcw className="size-3.5 text-muted-foreground" />
                  Reset
                </Button>
              ) : null}

              <div
                className="inline-flex w-fit items-center gap-1 rounded-full border border-white/75 bg-white/55 p-1 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.06]"
                role="group"
                aria-label="View mode"
              >
                <Button
                  type="button"
                  size="icon"
                  variant={viewMode === 'list' ? 'default' : 'ghost'}
                  className={cn(
                    'size-7 cursor-pointer rounded-full',
                    viewMode === 'list' && 'bg-[var(--doctor-accent,#2563EB)] text-[var(--doctor-accent-fg,#FFFFFF)] hover:bg-[var(--doctor-accent-hover,#1D4ED8)]',
                  )}
                  aria-label="List view"
                  aria-pressed={viewMode === 'list'}
                  onClick={() => setViewMode('list')}
                >
                  <List className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant={viewMode === 'grid' ? 'default' : 'ghost'}
                  className={cn(
                    'size-7 cursor-pointer rounded-full',
                    viewMode === 'grid' && 'bg-[var(--doctor-accent,#2563EB)] text-[var(--doctor-accent-fg,#FFFFFF)] hover:bg-[var(--doctor-accent-hover,#1D4ED8)]',
                  )}
                  aria-label="Grid view"
                  aria-pressed={viewMode === 'grid'}
                  onClick={() => setViewMode('grid')}
                >
                  <LayoutGrid className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="px-0 pt-0 pb-0">
          {loading && visibleItems.length === 0 ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Skeleton className="size-9 rounded-full" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-36" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </div>
                  <Skeleton className="h-6 w-20 rounded-full" />
                </div>
              ))}
            </div>
          ) : null}
          {error ? <p className="px-6 py-4 text-sm text-destructive">{error}</p> : null}
          {!loading && !error && visibleItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <div className={GLASS_ICON_CIRCLE}>
                <UserRound className="size-4 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-foreground">No doctors found</p>
              <p className="text-xs text-muted-foreground">
                {q || specializationFilter !== 'ALL' || status !== 'ACTIVE'
                  ? 'Try adjusting your search or filter criteria.'
                  : 'Register your first doctor to get started.'}
              </p>
              {q || specializationFilter !== 'ALL' || status !== 'ACTIVE' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-1 h-8 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-3.5 text-xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  onClick={() => {
                    setQ('');
                    setSpecializationFilter('ALL');
                    setStatus('ACTIVE');
                    setOffset(0);
                  }}
                >
                  <RotateCcw className="size-3.5" />
                  Reset filters
                </Button>
              ) : null}
            </div>
          ) : null}

          {visibleItems.length > 0 ? (
            <div
              className={cn(
                'transition-opacity duration-150',
                loading && 'pointer-events-none opacity-60',
              )}
            >
              {viewMode === 'grid' ? (
                <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleItems.map((doctor) => (
                    <div
                      key={doctor.id}
                      className={cn(LIQUID_GLASS_SUBCARD, 'relative flex flex-col justify-between gap-3 overflow-hidden p-4')}
                    >
                      <HelloDocPatternOverlay className="opacity-40" />
                      <div className="relative z-10 flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <DoctorAvatar
                            doctorId={doctor.id}
                            displayName={doctor.displayName}
                            status={doctor.status}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {doctor.displayName}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {doctor.specialization ?? 'General'}
                            </p>
                          </div>
                        </div>
                        <Badge
                          tone={doctor.status === 'ACTIVE' ? 'active' : 'suspended'}
                          className="shrink-0 gap-1 rounded-full px-2.5 py-0.5 font-medium"
                        >
                          {doctor.status === 'ACTIVE' ? (
                            <CheckCircle2 className="size-3" />
                          ) : (
                            <XCircle className="size-3" />
                          )}
                          {doctor.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>

                      <div className="relative z-10 flex items-center justify-between border-t border-white/50 pt-2.5 text-xs text-muted-foreground dark:border-white/10">
                        <span className="tracking-wide tabular-nums">{doctor.registrationNumber}</span>
                        <div className="flex items-center gap-1">
                          <TableActionButton asChild label={`View ${doctor.displayName}`} className="rounded-full">
                            <Link to={`/doctors/${doctor.id}`}>
                              <Eye className="size-3.5" />
                            </Link>
                          </TableActionButton>
                          <TableActionButton
                            label={
                              doctor.status === 'ACTIVE'
                                ? `Deactivate ${doctor.displayName}`
                                : `Reactivate ${doctor.displayName}`
                            }
                            tone={doctor.status === 'ACTIVE' ? 'destructive' : 'success'}
                            disabled={busyId === doctor.id}
                            className="rounded-full"
                            onClick={() => {
                              setError(null);
                              if (doctor.status === 'ACTIVE') {
                                setDeactivating(doctor);
                                return;
                              }
                              setReactivating(doctor);
                            }}
                          >
                            <Power className="size-3.5" />
                          </TableActionButton>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  {/* Mobile list view (no horizontal scroll) */}
                  <div className="divide-y divide-border/70 border-t border-border/70 md:hidden">
                {visibleItems.map((doctor) => (
                  <div key={doctor.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <DoctorAvatar
                        doctorId={doctor.id}
                        displayName={doctor.displayName}
                        status={doctor.status}
                        className="size-9"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-foreground">
                            {doctor.displayName}
                          </span>
                          <Badge
                            tone={doctor.status === 'ACTIVE' ? 'active' : 'suspended'}
                            className="shrink-0 gap-1 px-1.5 py-0 text-[10px] font-medium"
                          >
                            {doctor.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                          </Badge>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          <span className="tabular-nums">{doctor.registrationNumber}</span>
                          {doctor.specialization ? ` · ${doctor.specialization}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <TableActionButton asChild label={`View ${doctor.displayName}`}>
                        <Link to={`/doctors/${doctor.id}`}>
                          <Eye className="size-3.5" />
                        </Link>
                      </TableActionButton>
                      <TableActionButton
                        label={
                          doctor.status === 'ACTIVE'
                            ? `Deactivate ${doctor.displayName}`
                            : `Reactivate ${doctor.displayName}`
                        }
                        tone={doctor.status === 'ACTIVE' ? 'destructive' : 'success'}
                        disabled={busyId === doctor.id}
                        onClick={() => {
                          setError(null);
                          if (doctor.status === 'ACTIVE') {
                            setDeactivating(doctor);
                            return;
                          }
                          setReactivating(doctor);
                        }}
                      >
                        <Power className="size-3.5" />
                      </TableActionButton>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table view */}
              <div className="hidden md:block">
                <Table>
                <TableHeader>
                  <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                    <TableHead className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Doctor
                    </TableHead>
                    <TableHead className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Registration
                    </TableHead>
                    <TableHead className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Specialization
                    </TableHead>
                    <TableHead className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Status
                    </TableHead>
                    <TableHead className="text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleItems.map((doctor) => (
                    <TableRow
                      key={doctor.id}
                      className="border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <DoctorAvatar
                            doctorId={doctor.id}
                            displayName={doctor.displayName}
                            status={doctor.status}
                          />
                          <span className="font-semibold text-foreground">
                            {doctor.displayName}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs tracking-wide text-muted-foreground tabular-nums">
                        {doctor.registrationNumber}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {doctor.specialization ?? '—'}
                      </TableCell>
                      <TableCell>
                        <Badge
                          tone={doctor.status === 'ACTIVE' ? 'active' : 'suspended'}
                          className="gap-1 rounded-full px-2.5 py-0.5 font-medium"
                        >
                          {doctor.status === 'ACTIVE' ? (
                            <CheckCircle2 className="size-3" />
                          ) : (
                            <XCircle className="size-3" />
                          )}
                          {doctor.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <TableActionButton asChild label={`View ${doctor.displayName}`} className="rounded-full">
                            <Link to={`/doctors/${doctor.id}`}>
                              <Eye className="size-3.5" />
                            </Link>
                          </TableActionButton>
                          <TableActionButton
                            label={
                              doctor.status === 'ACTIVE'
                                ? `Deactivate ${doctor.displayName}`
                                : `Reactivate ${doctor.displayName}`
                            }
                            tone={doctor.status === 'ACTIVE' ? 'destructive' : 'success'}
                            disabled={busyId === doctor.id}
                            className="rounded-full"
                            onClick={() => {
                              setError(null);
                              if (doctor.status === 'ACTIVE') {
                                setDeactivating(doctor);
                                return;
                              }
                              setReactivating(doctor);
                            }}
                          >
                            <Power className="size-3.5" />
                          </TableActionButton>
                        </div>
                      </TableCell>
                    </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
                </>
              )}
              <div className="border-t border-white/50 bg-white/30 px-4 py-3 dark:border-white/10 dark:bg-white/[0.02]">
                <TablePagination
                  variant="compact"
                  total={total}
                  limit={limit}
                  offset={offset}
                  pageSizeOptions={[10, 20, 30, 50]}
                  onPageChange={(newOffset) => {
                    setOffset(newOffset);
                  }}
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

      <DoctorDeactivateDialog
        doctor={deactivating}
        onOpenChange={(open) => {
          if (!open) setDeactivating(null);
        }}
        onDeactivated={(message) => {
          setDeactivating(null);
          notify.success(message);
          setSummaryKey((key) => key + 1);
          void load();
        }}
      />

      <ConfirmActionDialog
        open={reactivating !== null}
        onOpenChange={(open) => {
          if (!open) setReactivating(null);
        }}
        title={`Reactivate ${reactivating?.displayName ?? 'doctor'}?`}
        description="This doctor will become active again and available for new consultation sessions."
        confirmLabel="Reactivate"
        busy={Boolean(reactivating && busyId === reactivating.id)}
        onConfirm={async () => {
          if (!reactivating) return;
          setBusyId(reactivating.id);
          try {
            await api(`/clinic/doctors/${reactivating.id}/reactivate`, { method: 'POST', json: {} });
            notify.success(`${reactivating.displayName} reactivated.`);
            setReactivating(null);
            setSummaryKey((key) => key + 1);
            await load();
          } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Status update failed');
          } finally {
            setBusyId(null);
          }
        }}
      />

      <DoctorFormDialog
        open={formOpen}
        onOpenChange={closeForm}
        doctorId={null}
        onSaved={() => {
          setSummaryKey((key) => key + 1);
          void load();
        }}
      />
    </div>
  );
}
