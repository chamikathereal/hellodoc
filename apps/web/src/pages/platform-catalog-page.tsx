import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Activity, ClipboardList, GraduationCap, PauseCircle, Stethoscope, Users } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TablePagination } from '@/components/ui/table-pagination';
import { CatalogCardGrid } from '@/features/platform-catalog/components/CatalogCardGrid';
import type { CatalogItem } from '@/features/platform-catalog/components/CatalogItemCard';
import { CatalogSummaryCards } from '@/features/platform-catalog/components/CatalogSummaryCards';
import { CatalogTableView } from '@/features/platform-catalog/components/CatalogTableView';
import {
  CatalogToolbar,
  type CatalogStatusFilter,
  type CatalogViewMode,
} from '@/features/platform-catalog/components/CatalogToolbar';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';

type CatalogPage = {
  items: CatalogItem[];
  total: number;
  limit: number;
  offset: number;
  activeCount?: number;
  inactiveCount?: number;
  totalAll?: number;
};

const createSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
});

type CreateValues = z.infer<typeof createSchema>;

export function PlatformCatalogPage({
  kind,
  title,
  singular,
}: {
  kind:
    | 'specializations'
    | 'qualifications'
    | 'relationships'
    | 'pause-reasons'
    | 'conditions'
    | 'chief-complaints'
    | 'exam-findings';
  title: string;
  singular: string;
}) {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({ totalAll: 0, active: 0, inactive: 0 });
  const [limit, setLimit] = useState(12);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<CatalogStatusFilter>('ALL');
  const [viewMode, setViewMode] = useState<CatalogViewMode>('table');
  const [query, setQuery] = useState<{ q: string; status: CatalogStatusFilter; offset: number }>({
    q: '',
    status: 'ALL',
    offset: 0,
  });
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<CatalogItem | null>(null);

  const form = useForm<CreateValues>({
    resolver: zodResolver(createSchema),
    defaultValues: { name: '' },
  });

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const next = q.trim();
      setQuery((current) =>
        current.q === next && current.status === statusFilter
          ? current
          : { q: next, status: statusFilter, offset: 0 },
      );
    }, 300);
    return () => window.clearTimeout(handle);
  }, [q, statusFilter]);

  useEffect(() => {
    setQuery({ q: '', status: 'ALL', offset: 0 });
    setQ('');
    setStatusFilter('ALL');
  }, [kind]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        limit: String(limit),
        offset: String(query.offset),
      });
      if (query.q) params.set('q', query.q);
      if (query.status !== 'ALL') params.set('status', query.status);
      const data = await api<CatalogPage>(`/platform/${kind}?${params}`);
      if (data.items.length === 0 && query.offset > 0) {
        setQuery((current) => ({ ...current, offset: Math.max(0, current.offset - limit) }));
        return;
      }
      setItems(data.items);
      setTotal(data.total);
      setCounts({
        totalAll: data.totalAll ?? data.total,
        active: data.activeCount ?? data.items.filter((i) => i.active).length,
        inactive: data.inactiveCount ?? data.items.filter((i) => !i.active).length,
      });
      setError(null);
    } finally {
      setLoading(false);
    }
  }, [kind, query, limit]);

  useEffect(() => {
    void load().catch(() => setError(`Failed to load ${title.toLowerCase()}`));
  }, [load, title]);

  const handleSaveEdit = async (item: CatalogItem) => {
    setBusyId(item.id);
    setError(null);
    try {
      await api(`/platform/${kind}/${item.id}`, {
        method: 'PATCH',
        json: { name: editName },
      });
      setEditingId(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleSetActive = async (item: CatalogItem, active: boolean) => {
    setBusyId(item.id);
    setError(null);
    try {
      await api(`/platform/${kind}/${item.id}`, {
        method: 'PATCH',
        json: { active },
      });
      setDeactivateTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  };

  const ItemIcon =
    kind === 'specializations'
      ? Stethoscope
      : kind === 'qualifications'
        ? GraduationCap
        : kind === 'pause-reasons'
          ? PauseCircle
          : kind === 'conditions'
            ? Activity
            : kind === 'chief-complaints' || kind === 'exam-findings'
              ? ClipboardList
              : Users;

  const hasFilters = Boolean(query.q) || query.status !== 'ALL';

  const openAddDialog = () => {
    form.reset({ name: '' });
    setAddOpen(true);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
        <p className="text-sm text-muted-foreground">
          {kind === 'conditions' || kind === 'chief-complaints' || kind === 'exam-findings'
            ? 'Global OPD clinical catalog used by doctors during consultations. Deactivate instead of deleting.'
            : 'Global catalog used by all clinics when adding doctors. Deactivate instead of deleting.'}
        </p>
      </div>

      <CatalogSummaryCards title={title} counts={counts} />

      <CatalogToolbar
        title={title}
        singular={singular}
        search={q}
        onSearchChange={setQ}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        onAddClick={openAddDialog}
      />

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {viewMode === 'table' ? (
        <CatalogTableView
          items={items}
          title={title}
          singular={singular}
          icon={ItemIcon}
          offset={query.offset}
          loading={loading}
          hasFilters={hasFilters}
          editingId={editingId}
          editName={editName}
          busyId={busyId}
          onEditNameChange={setEditName}
          onStartEdit={(item) => {
            setEditingId(item.id);
            setEditName(item.name);
          }}
          onCancelEdit={() => setEditingId(null)}
          onSaveEdit={(item) => void handleSaveEdit(item)}
          onToggleStatus={(item) => {
            if (item.active) {
              setDeactivateTarget(item);
            } else {
              void handleSetActive(item, true);
            }
          }}
          onClearFilters={() => {
            setQ('');
            setStatusFilter('ALL');
          }}
          onAddClick={openAddDialog}
        />
      ) : (
        <CatalogCardGrid
          items={items}
          title={title}
          singular={singular}
          icon={ItemIcon}
          loading={loading}
          hasFilters={hasFilters}
          editingId={editingId}
          editName={editName}
          busyId={busyId}
          onEditNameChange={setEditName}
          onStartEdit={(item) => {
            setEditingId(item.id);
            setEditName(item.name);
          }}
          onCancelEdit={() => setEditingId(null)}
          onSaveEdit={(item) => void handleSaveEdit(item)}
          onToggleStatus={(item) => {
            if (item.active) {
              setDeactivateTarget(item);
            } else {
              void handleSetActive(item, true);
            }
          }}
          onClearFilters={() => {
            setQ('');
            setStatusFilter('ALL');
          }}
          onAddClick={openAddDialog}
        />
      )}

      {total > 0 ? (
        <TablePagination
          total={total}
          limit={limit}
          offset={query.offset}
          pageSizeOptions={[12, 24, 36, 48]}
          onPageChange={(nextOffset) => setQuery((current) => ({ ...current, offset: nextOffset }))}
          onLimitChange={(nextLimit) => {
            setLimit(nextLimit);
            setQuery((current) => ({ ...current, offset: 0 }));
          }}
          disabled={loading}
          className="rounded-lg border border-border bg-card px-4 py-3 shadow-xs"
        />
      ) : null}

      {/* Add Catalog Item Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md">
          <form
            onSubmit={form.handleSubmit(
              async (values) => {
                setError(null);
                try {
                  await api(`/platform/${kind}`, { method: 'POST', json: values });
                  form.reset({ name: '' });
                  setAddOpen(false);
                  if (query.offset !== 0) setQuery((current) => ({ ...current, offset: 0 }));
                  else await load();
                } catch (err) {
                  setError(err instanceof ApiError ? err.message : 'Create failed');
                }
              },
              (errors) => notify.formErrors(errors),
            )}
            noValidate
            className="space-y-4"
          >
            <DialogHeader>
              <DialogTitle>Add {singular}</DialogTitle>
              <DialogDescription>
                Add a new {singular.toLowerCase()} to the global HelloDoc catalog.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="catalog-add-name">Name</Label>
              <Input
                id="catalog-add-name"
                placeholder={`e.g. ${singular}`}
                autoFocus
                {...form.register('name')}
              />
              {form.formState.errors.name ? (
                <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
              ) : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={form.formState.isSubmitting}
                className="text-white! hover:text-white!"
              >
                {form.formState.isSubmitting ? 'Adding…' : `Add ${singular}`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deactivate Confirmation Dialog */}
      <Dialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(open) => {
          if (!open) setDeactivateTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Deactivate {singular}</DialogTitle>
            <DialogDescription>
              Are you sure you want to deactivate{' '}
              <strong className="text-foreground">{deactivateTarget?.name}</strong>? Clinics will
              no longer see it when adding new doctors, while existing doctor records remain intact.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={Boolean(deactivateTarget && busyId === deactivateTarget.id)}
              onClick={() => setDeactivateTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={Boolean(deactivateTarget && busyId === deactivateTarget.id)}
              onClick={() => {
                if (deactivateTarget) void handleSetActive(deactivateTarget, false);
              }}
            >
              {deactivateTarget && busyId === deactivateTarget.id ? 'Deactivating…' : 'Deactivate'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function PlatformSpecializationsPage() {
  return (
    <PlatformCatalogPage
      kind="specializations"
      title="Specializations"
      singular="Specialization"
    />
  );
}

export function PlatformQualificationsPage() {
  return (
    <PlatformCatalogPage
      kind="qualifications"
      title="Qualifications"
      singular="Qualification"
    />
  );
}

export function PlatformRelationshipsPage() {
  return (
    <PlatformCatalogPage
      kind="relationships"
      title="Relationships"
      singular="Relationship"
    />
  );
}

export function PlatformPauseReasonsPage() {
  return (
    <PlatformCatalogPage
      kind="pause-reasons"
      title="Pause Reasons"
      singular="Pause Reason"
    />
  );
}

export function PlatformConditionsPage() {
  const [tab, setTab] = useState<'conditions' | 'chief-complaints' | 'exam-findings'>('conditions');
  const meta =
    tab === 'conditions'
      ? { title: 'Medical Conditions', singular: 'Medical Condition' }
      : tab === 'chief-complaints'
        ? { title: 'Chief Complaints', singular: 'Chief Complaint' }
        : { title: 'Examination Findings', singular: 'Examination Finding' };

  return (
    <div className="space-y-4">
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="conditions">Medical Conditions</TabsTrigger>
          <TabsTrigger value="chief-complaints">Chief Complaints</TabsTrigger>
          <TabsTrigger value="exam-findings">Examination Findings</TabsTrigger>
        </TabsList>
      </Tabs>
      <PlatformCatalogPage
        kind={tab}
        title={meta.title}
        singular={meta.singular}
      />
    </div>
  );
}
