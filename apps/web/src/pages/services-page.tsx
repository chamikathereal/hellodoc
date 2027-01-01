import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  DollarSign,
  Layers,
  Pencil,
  Pill,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Sparkles,
  Stethoscope,
  Syringe,
  Tag,
  Trash2,
} from 'lucide-react';
import { TableActionButton } from '@/components/action-buttons';
import { ConfirmActionDialog } from '@/components/confirm-action-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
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
  DeleteServiceDialog,
  ServiceFormDialog,
  type ServiceRecord,
} from '@/components/service-form-dialog';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { api, ApiError } from '@/lib/api';
import { useClinicAuth } from '@/lib/auth';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';

const SERVICE_ROW_ACCENTS = [
  'bg-sky-50/90 hover:bg-sky-100/75 dark:bg-sky-500/[0.09] dark:hover:bg-sky-500/[0.15]',
  'bg-emerald-50/90 hover:bg-emerald-100/75 dark:bg-emerald-500/[0.09] dark:hover:bg-emerald-500/[0.15]',
  'bg-amber-50/90 hover:bg-amber-100/75 dark:bg-amber-500/[0.09] dark:hover:bg-amber-500/[0.15]',
  'bg-violet-50/90 hover:bg-violet-100/75 dark:bg-violet-500/[0.09] dark:hover:bg-violet-500/[0.15]',
  'bg-rose-50/90 hover:bg-rose-100/75 dark:bg-rose-500/[0.09] dark:hover:bg-rose-500/[0.15]',
  'bg-indigo-50/90 hover:bg-indigo-100/75 dark:bg-indigo-500/[0.09] dark:hover:bg-indigo-500/[0.15]',
  'bg-orange-50/90 hover:bg-orange-100/75 dark:bg-orange-500/[0.09] dark:hover:bg-orange-500/[0.15]',
  'bg-teal-50/90 hover:bg-teal-100/75 dark:bg-teal-500/[0.09] dark:hover:bg-teal-500/[0.15]',
  'bg-fuchsia-50/90 hover:bg-fuchsia-100/75 dark:bg-fuchsia-500/[0.09] dark:hover:bg-fuchsia-500/[0.15]',
  'bg-lime-50/90 hover:bg-lime-100/75 dark:bg-lime-500/[0.09] dark:hover:bg-lime-500/[0.15]',
] as const;

type ServiceCategoryKey = 'CONSULT' | 'MEDS' | 'PROCEDURES' | 'LAB' | 'OTHER';

function getCategory(svc: ServiceRecord): ServiceCategoryKey {
  const code = svc.code.toUpperCase();
  const name = svc.name.toLowerCase();
  if (code.includes('DOC') || code.includes('CONSULT') || code.includes('CLINIC') || name.includes('consult')) {
    return 'CONSULT';
  }
  if (code.includes('MED') || name.includes('medicine') || name.includes('pharmacy') || name.includes('drug')) {
    return 'MEDS';
  }
  if (code.includes('NURSING') || code.includes('PROCEDURE') || name.includes('dressing') || name.includes('procedure')) {
    return 'PROCEDURES';
  }
  if (code.includes('LAB') || code.includes('TEST') || name.includes('lab') || name.includes('investigation') || name.includes('blood')) {
    return 'LAB';
  }
  return 'OTHER';
}

function getServiceIcon(category: ServiceCategoryKey) {
  switch (category) {
    case 'CONSULT':
      return <Stethoscope className="size-4 text-emerald-600 dark:text-emerald-400" />;
    case 'MEDS':
      return <Pill className="size-4 text-sky-600 dark:text-sky-400" />;
    case 'PROCEDURES':
      return <Syringe className="size-4 text-amber-600 dark:text-amber-400" />;
    case 'LAB':
      return <Sparkles className="size-4 text-purple-600 dark:text-purple-400" />;
    default:
      return <Receipt className="size-4 text-muted-foreground" />;
  }
}

function serviceRowAccent(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return SERVICE_ROW_ACCENTS[hash % SERVICE_ROW_ACCENTS.length]!;
}

export function ServicesPage() {
  const { user } = useClinicAuth();
  const canManageServices = user?.role !== 'clinic_cashier';
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter & Search state
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [limit, setLimit] = useState(10);
  const [offset, setOffset] = useState(0);

  // Dialog states
  const [formOpen, setFormOpen] = useState(false);
  const [selectedService, setSelectedService] = useState<ServiceRecord | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [serviceToDelete, setServiceToDelete] = useState<ServiceRecord | null>(null);
  const [serviceToToggle, setServiceToToggle] = useState<ServiceRecord | null>(null);
  const [toggleBusy, setToggleBusy] = useState(false);

  const loadServices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<{ items: ServiceRecord[] }>('/clinic/billing/services');
      setServices(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load clinic services');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadServices();
  }, [loadServices]);

  // KPI Calculations
  const kpis = useMemo(() => {
    const total = services.length;
    const active = services.filter((s) => s.active).length;
    const inactive = total - active;
    const activePrices = services
      .filter((s) => s.active)
      .map((s) => Number(s.price))
      .filter((p) => !Number.isNaN(p));
    const avgFee =
      activePrices.length > 0
        ? activePrices.reduce((sum, p) => sum + p, 0) / activePrices.length
        : 0;

    return { total, active, inactive, avgFee };
  }, [services]);

  // Filtered List
  const filtered = useMemo(() => {
    return services.filter((svc) => {
      if (tab === 'ACTIVE' && !svc.active) return false;
      if (tab === 'INACTIVE' && svc.active) return false;
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return (
        svc.code.toLowerCase().includes(q) ||
        svc.name.toLowerCase().includes(q) ||
        (svc.description?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [services, tab, search]);

  useEffect(() => {
    setOffset(0);
  }, [tab, search]);

  useEffect(() => {
    if (offset > 0 && offset >= filtered.length) {
      setOffset(Math.max(0, Math.floor((filtered.length - 1) / limit) * limit));
    }
  }, [filtered.length, limit, offset]);

  const paginated = useMemo(
    () => filtered.slice(offset, offset + limit),
    [filtered, offset, limit],
  );

  // Match PosRegister's deterministic per-service color assignment
  const serviceAccentMap = useMemo(() => {
    const map = new Map<string, string>();
    services.forEach((svc, i) => {
      map.set(svc.id, SERVICE_ROW_ACCENTS[i % SERVICE_ROW_ACCENTS.length]!);
    });
    return map;
  }, [services]);

  function handleToggleActive(service: ServiceRecord, e: React.MouseEvent) {
    e.stopPropagation();
    setServiceToToggle(service);
  }

  async function confirmToggleActive() {
    if (!serviceToToggle) return;
    const nextActive = !serviceToToggle.active;
    setToggleBusy(true);
    try {
      await api(`/clinic/billing/services/${serviceToToggle.id}`, {
        method: 'PATCH',
        json: { active: nextActive },
      });
      setServices((prev) =>
        prev.map((s) => (s.id === serviceToToggle.id ? { ...s, active: nextActive } : s)),
      );
      notify.success(
        `Service "${serviceToToggle.name}" (${serviceToToggle.code}) marked as ${nextActive ? 'Active' : 'Inactive'}.`,
      );
      setServiceToToggle(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update service status');
    } finally {
      setToggleBusy(false);
    }
  }

  function handleEdit(service: ServiceRecord) {
    setSelectedService(service);
    setFormOpen(true);
  }

  function handleDelete(service: ServiceRecord) {
    setServiceToDelete(service);
    setDeleteOpen(true);
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl md:text-3xl">
            Services &amp; Pricing
          </h1>
          <p className="mt-0.5 hidden text-sm text-muted-foreground sm:block">
            Manage consultation fees, dispensary charges, procedure rates, and billing catalog items.
          </p>
        </div>
        {canManageServices ? (
          <Button
            type="button"
            onClick={() => {
              setSelectedService(null);
              setFormOpen(true);
            }}
            className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm transition-colors hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
          >
            <Plus className="size-4" />
            Add Service
          </Button>
        ) : null}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Card
          role="button"
          tabIndex={0}
          aria-pressed={tab === 'ALL'}
          title="Click to show all services"
          onClick={() => setTab('ALL')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setTab('ALL');
            }
          }}
          className={cn(
            'cursor-pointer rounded-3xl border ring-1 ring-white/35 backdrop-blur-xl transition-all duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
            tab === 'ALL' && 'ring-2 ring-white/50',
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
              <Layers className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider opacity-85 sm:text-xs">
                Total Services
              </p>
              {loading && services.length === 0 ? (
                <Skeleton className="mt-1 h-7 w-14 bg-white/25" />
              ) : (
                <p className="mt-0.5 text-2xl font-bold tracking-tight tabular-nums">
                  {kpis.total.toLocaleString()}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] opacity-80">
                Catalog items registered
              </p>
            </div>
          </CardContent>
        </Card>

        <Card
          role="button"
          tabIndex={0}
          aria-pressed={tab === 'ACTIVE'}
          title="Click to filter"
          onClick={() => setTab(tab === 'ACTIVE' ? 'ALL' : 'ACTIVE')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setTab(tab === 'ACTIVE' ? 'ALL' : 'ACTIVE');
            }
          }}
          className={cn(
            LIQUID_GLASS_CARD,
            'cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
            tab === 'ACTIVE' && 'border-[var(--doctor-accent,#2563EB)]/45 ring-2 ring-[var(--doctor-accent,#2563EB)]/25',
          )}
        >
          <CardContent className="flex items-center gap-3.5 p-4 sm:p-5">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-10 text-emerald-600 dark:text-emerald-400')}>
              <CheckCircle2 className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
                Active Services
              </p>
              {loading && services.length === 0 ? (
                <Skeleton className="mt-1 h-7 w-14" />
              ) : (
                <p className="mt-0.5 text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {kpis.active.toLocaleString()}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {kpis.total > 0 ? `${Math.round((kpis.active / kpis.total) * 100)}%` : '0%'} available for billing
              </p>
            </div>
          </CardContent>
        </Card>

        <Card
          role="button"
          tabIndex={0}
          aria-pressed={tab === 'INACTIVE'}
          title="Click to filter"
          onClick={() => setTab(tab === 'INACTIVE' ? 'ALL' : 'INACTIVE')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setTab(tab === 'INACTIVE' ? 'ALL' : 'INACTIVE');
            }
          }}
          className={cn(
            LIQUID_GLASS_CARD,
            'cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
            tab === 'INACTIVE' && 'border-[var(--doctor-accent,#2563EB)]/45 ring-2 ring-[var(--doctor-accent,#2563EB)]/25',
          )}
        >
          <CardContent className="flex items-center gap-3.5 p-4 sm:p-5">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-10 text-amber-600 dark:text-amber-400')}>
              <Archive className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
                Inactive / Archived
              </p>
              {loading && services.length === 0 ? (
                <Skeleton className="mt-1 h-7 w-14" />
              ) : (
                <p className="mt-0.5 text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {kpis.inactive.toLocaleString()}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                Deactivated or seasonal
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={LIQUID_GLASS_CARD}>
          <CardContent className="flex items-center gap-3.5 p-4 sm:p-5">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-10 text-[var(--doctor-accent-2-text,#0284C7)]')}>
              <DollarSign className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
                Average Service Fee
              </p>
              {loading && services.length === 0 ? (
                <Skeleton className="mt-1 h-7 w-24" />
              ) : (
                <p className="mt-0.5 truncate text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  LKR {kpis.avgFee.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                Across active standard services
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Table Card */}
      <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
        <CardHeader className="gap-4 border-b border-white/60 pb-4 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className={GLASS_ICON_CIRCLE}>
              <Tag className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold">Service catalog</CardTitle>
              <CardDescription className="text-xs">
                Filter by status or search by service code, name, or description.
              </CardDescription>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { value: 'ALL', label: `All (${kpis.total})` },
                  { value: 'ACTIVE', label: `Active (${kpis.active})` },
                  { value: 'INACTIVE', label: `Inactive (${kpis.inactive})` },
                ] as const
              ).map((item) => {
                const active = tab === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setTab(item.value)}
                    className={cn(
                      'inline-flex h-8 cursor-pointer items-center whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-all',
                      active
                        ? 'border-[var(--doctor-accent,#2563EB)]/35 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] text-[var(--doctor-accent-text,#2563EB)] shadow-2xs'
                        : 'border-white/80 bg-white/65 text-slate-700 hover:bg-white dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search by code or name..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-9 rounded-full border-white/80 bg-white/70 pl-9 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                />
              </div>
              {search || tab !== 'ALL' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/65 px-3.5 backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  onClick={() => {
                    setSearch('');
                    setTab('ALL');
                  }}
                >
                  <RotateCcw className="size-3.5 text-muted-foreground" />
                  Reset
                </Button>
              ) : null}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading && services.length === 0 ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-6 w-28 rounded-full" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-44" />
                      <Skeleton className="h-3 w-56" />
                    </div>
                  </div>
                  <Skeleton className="h-6 w-20 rounded-full" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <div className={GLASS_ICON_CIRCLE}>
                <Tag className="size-4 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-foreground">No services found</p>
              <p className="text-xs text-muted-foreground">
                {search || tab !== 'ALL'
                  ? 'Try adjusting your search or status filter.'
                  : canManageServices
                    ? 'Register your first billing service to get started.'
                    : 'No services registered yet.'}
              </p>
              {search || tab !== 'ALL' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-1 h-8 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-3.5 text-xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  onClick={() => {
                    setSearch('');
                    setTab('ALL');
                  }}
                >
                  <RotateCcw className="size-3.5" />
                  Reset filters
                </Button>
              ) : null}
            </div>
          ) : (
            <div
              className={cn(
                'transition-opacity duration-150',
                loading && services.length > 0 && 'pointer-events-none opacity-60',
              )}
            >
              <Table>
                <TableHeader>
                  <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                    <TableHead className="h-10 w-[160px] py-2 pl-6 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Code
                    </TableHead>
                    <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Service Name &amp; Description
                    </TableHead>
                    <TableHead className="h-10 w-[140px] py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Price (LKR)
                    </TableHead>
                    <TableHead className="h-10 w-[150px] py-2 text-center text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Status
                    </TableHead>
                    {canManageServices ? (
                      <TableHead className="h-10 w-[130px] py-2 pr-6 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Actions
                      </TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginated.map((service) => {
                    const rowAccent = serviceAccentMap.get(service.id) ?? serviceRowAccent(service.id);
                    return (
                      <TableRow
                        key={service.id}
                        className={cn(
                          'border-white/50 transition-colors dark:border-white/10',
                          rowAccent,
                        )}
                      >
                        <TableCell className="py-2.5 pl-6">
                          <Badge tone="suspended" className="rounded-full bg-white/75 px-2.5 py-0.5 font-mono text-xs dark:bg-white/10">
                            {service.code}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className="shrink-0">{getServiceIcon(getCategory(service))}</span>
                            <div className="min-w-0">
                              <div className="font-medium text-foreground">{service.name}</div>
                              {service.description ? (
                                <div className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                                  {service.description}
                                </div>
                              ) : null}
                            </div>
                          </div>
                        </TableCell>
                      <TableCell className="py-2.5 text-right font-semibold text-foreground tabular-nums">
                        {Number(service.price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell className="py-2.5 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <Badge
                            tone={service.active ? 'active' : 'suspended'}
                            className="gap-1.5 rounded-full px-2.5 py-0.5 font-medium"
                          >
                            <span
                              className={
                                service.active
                                  ? 'size-1.5 rounded-full bg-emerald-500'
                                  : 'size-1.5 rounded-full bg-slate-400'
                              }
                            />
                            {service.active ? 'Active' : 'Inactive'}
                          </Badge>
                          {canManageServices ? (
                            <Switch
                              checked={service.active}
                              onCheckedChange={() => {}}
                              onClick={(e) => handleToggleActive(service, e)}
                              title={service.active ? 'Click to deactivate' : 'Click to activate'}
                            />
                          ) : null}
                        </div>
                      </TableCell>
                      {canManageServices ? (
                        <TableCell className="py-2.5 pr-6 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <TableActionButton
                              label={`Edit ${service.name}`}
                              className="rounded-full"
                              onClick={() => handleEdit(service)}
                            >
                              <Pencil className="size-3.5" />
                            </TableActionButton>
                            <TableActionButton
                              label={`Delete or archive ${service.name}`}
                              tone="destructive"
                              className="rounded-full"
                              onClick={() => handleDelete(service)}
                            >
                              <Trash2 className="size-3.5" />
                            </TableActionButton>
                          </div>
                        </TableCell>
                      ) : null}
                    </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <div className="border-t border-white/50 bg-white/30 px-4 py-3 dark:border-white/10 dark:bg-white/[0.02]">
                <TablePagination
                  variant="compact"
                  total={filtered.length}
                  limit={limit}
                  offset={offset}
                  onPageChange={setOffset}
                  onLimitChange={(nextLimit) => {
                    setLimit(nextLimit);
                    setOffset(0);
                  }}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {canManageServices ? (
        <>
          {/* Add / Edit Dialog */}
          <ServiceFormDialog
            open={formOpen}
            onOpenChange={setFormOpen}
            service={selectedService}
            existingCodes={services.map((s) => s.code)}
            onSuccess={() => {
              notify.success(
                selectedService
                  ? `Service "${selectedService.name}" updated successfully.`
                  : 'New billing service registered successfully.',
              );
              void loadServices();
            }}
          />

          {/* Delete / Archive Confirmation Dialog */}
          <DeleteServiceDialog
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            service={serviceToDelete}
            onSuccess={(msg) => {
              notify.success(msg);
              void loadServices();
            }}
          />

          {/* Toggle Active Confirmation Dialog */}
          <ConfirmActionDialog
            open={serviceToToggle !== null}
            onOpenChange={(open) => {
              if (!open) setServiceToToggle(null);
            }}
            title={
              serviceToToggle?.active
                ? `Deactivate "${serviceToToggle.name}"?`
                : `Activate "${serviceToToggle?.name ?? 'service'}"?`
            }
            description={
              serviceToToggle?.active
                ? 'This service will be hidden from cashier POS and new invoices.'
                : 'This service will become available for cashier POS and invoices.'
            }
            confirmLabel={serviceToToggle?.active ? 'Deactivate' : 'Activate'}
            tone={serviceToToggle?.active ? 'destructive' : 'default'}
            busy={toggleBusy}
            onConfirm={confirmToggleActive}
          />
        </>
      ) : null}
    </div>
  );
}
