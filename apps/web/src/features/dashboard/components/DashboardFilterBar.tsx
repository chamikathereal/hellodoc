import { useMemo, useState } from 'react';
import { Calendar, Check, ChevronDown, Clock, Search, User } from 'lucide-react';
import { RefreshButton, ResetButton } from '@/components/action-buttons';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatSessionTime } from '@/features/sessions/utils/session-formatters';
import { cn } from '@/lib/utils';
import type { DashboardFilters } from '../types';

type DoctorOption = {
  id: string;
  displayName: string;
  status?: 'ACTIVE' | 'INACTIVE';
};

type SessionOption = {
  id: string;
  doctorId: string;
  doctorDisplayName: string | null;
  localDate: string;
  startAt?: string;
  endAt?: string;
};

type ComboboxOption = {
  id: string;
  label: string;
  haystack: string;
};

interface DashboardFilterBarProps {
  filters: DashboardFilters;
  onChange: (patch: Partial<DashboardFilters>) => void;
  onReset: () => void;
  onRefresh: () => void;
  refreshing?: boolean;
  isDirty?: boolean;
  doctors: DoctorOption[];
  sessions: SessionOption[];
  loading?: boolean;
}

const BRIGHT_BLUE_FILTER_PILL =
  'h-9 cursor-pointer rounded-full border-[var(--doctor-accent,#2563EB)] bg-[var(--doctor-accent,#2563EB)] text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]! shadow-sm transition-colors hover:border-[var(--doctor-accent-hover,#1D4ED8)] hover:bg-[var(--doctor-accent-hover,#1D4ED8)] hover:text-[var(--doctor-accent-fg,#FFFFFF)]! focus:outline-hidden focus:ring-2 focus:ring-[var(--doctor-accent,#2563EB)]/40';

/**
 * Date · doctor · start–end, so sessions of the same doctor on the same day can be told apart.
 * The doctor name is left out once a doctor is selected in the previous filter.
 */
function sessionLabel(s: SessionOption, showDoctor: boolean): string {
  const doctor = showDoctor ? ` · ${s.doctorDisplayName || 'Clinic'}` : '';
  const time = s.startAt && s.endAt ? ` · ${formatSessionTime(s.startAt, s.endAt)}` : '';
  return `${s.localDate}${doctor}${time}`;
}

/** Shared searchable popover combobox used for both Doctor and Consultation Session filters. */
function SearchableFilterCombobox({
  options,
  value,
  allLabel,
  searchPlaceholder,
  emptyEntityLabel,
  onChange,
}: {
  options: ComboboxOption[];
  value: string;
  allLabel: string;
  searchPlaceholder: string;
  emptyEntityLabel: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = terms.length
    ? options.filter((o) => terms.every((t) => o.haystack.includes(t)))
    : options;
  const selected = value === 'all' ? null : options.find((o) => o.id === value);

  const select = (id: string) => {
    onChange(id);
    setOpen(false);
    setQuery('');
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery('');
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          className={cn(BRIGHT_BLUE_FILTER_PILL, 'flex w-full items-center justify-between gap-2 px-3.5 text-left')}
        >
          <span className="truncate">{selected ? selected.label : allLabel}</span>
          <ChevronDown className="size-3.5 shrink-0 opacity-85" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-72 p-0">
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="size-3.5 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filtered[0]) {
                e.preventDefault();
                select(filtered[0].id);
              }
            }}
            placeholder={searchPlaceholder}
            className="h-9 w-full bg-transparent text-xs outline-hidden placeholder:text-muted-foreground"
          />
        </div>
        <div className="max-h-72 overflow-y-auto p-1" role="listbox">
          {!terms.length ? (
            <FilterOptionRow label={allLabel} active={value === 'all'} onSelect={() => select('all')} />
          ) : null}
          {filtered.map((o) => (
            <FilterOptionRow key={o.id} label={o.label} active={o.id === value} onSelect={() => select(o.id)} />
          ))}
          {terms.length && !filtered.length ? (
            <p className="px-2 py-3 text-center text-xs text-muted-foreground">
              No {emptyEntityLabel} match “{query.trim()}”
            </p>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function FilterOptionRow({
  label,
  active,
  onSelect,
}: {
  label: string;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      onClick={onSelect}
      className={cn(
        'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs hover:bg-accent hover:text-accent-foreground',
        active && 'bg-accent/60 font-medium',
      )}
    >
      <Check className={cn('size-3.5 shrink-0', active ? 'opacity-100' : 'opacity-0')} />
      <span className="truncate">{label}</span>
    </button>
  );
}

export function DashboardFilterBar({
  filters,
  onChange,
  onReset,
  onRefresh,
  refreshing = false,
  isDirty = false,
  doctors,
  sessions,
  loading = false,
}: DashboardFilterBarProps) {
  const activeDoctors = useMemo(
    () => doctors.filter((d) => !d.status || d.status === 'ACTIVE'),
    [doctors],
  );
  const doctorOptions = useMemo<ComboboxOption[]>(
    () =>
      activeDoctors.map((d) => ({
        id: d.id,
        label: d.displayName,
        haystack: d.displayName.toLowerCase(),
      })),
    [activeDoctors],
  );

  const doctorSelected = filters.doctorId !== 'all';
  const sessionOptions = useMemo(() => {
    const filtered = doctorSelected
      ? sessions.filter((s) => s.doctorId === filters.doctorId)
      : sessions;

    const result: SessionOption[] = [];
    const seenIds = new Set<string>();
    const seenSlots = new Set<string>();
    for (const s of filtered) {
      if (seenIds.has(s.id)) continue;
      seenIds.add(s.id);
      const slotKey = `${s.doctorId}|${s.localDate}|${s.startAt ?? ''}|${s.endAt ?? ''}`;
      if (seenSlots.has(slotKey)) continue;
      seenSlots.add(slotKey);
      result.push(s);
    }
    return result;
  }, [sessions, doctorSelected, filters.doctorId]);

  const sessionComboboxOptions = useMemo<ComboboxOption[]>(
    () =>
      sessionOptions.map((s) => {
        const label = sessionLabel(s, !doctorSelected);
        const haystack = `${label} ${label.replace(/\b0(\d:)/g, '$1')}`.toLowerCase();
        return { id: s.id, label, haystack };
      }),
    [sessionOptions, doctorSelected],
  );

  const handleDateRangeChange = (next: { from: string; to: string }) => {
    const patch: Partial<DashboardFilters> = { from: next.from, to: next.to };

    if (filters.sessionId !== 'all') {
      const selectedSession = sessionOptions.find((s) => s.id === filters.sessionId);
      const [rangeFrom, rangeTo] =
        next.from && next.to && next.from > next.to ? [next.to, next.from] : [next.from, next.to];
      if (
        !selectedSession ||
        (rangeFrom && selectedSession.localDate < rangeFrom) ||
        (rangeTo && selectedSession.localDate > rangeTo)
      ) {
        patch.sessionId = 'all';
      }
    }

    onChange(patch);
  };

  const handleSessionChange = (sessionId: string) => {
    if (sessionId === 'all') {
      onChange({ sessionId: 'all' });
      return;
    }
    const selectedSession = sessionOptions.find((s) => s.id === sessionId);
    if (selectedSession?.localDate) {
      onChange({
        sessionId,
        from: selectedSession.localDate,
        to: selectedSession.localDate,
      });
      return;
    }
    onChange({ sessionId });
  };

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      {/* Left: Doctor and Consultation Session */}
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:flex-1 lg:grid-cols-[minmax(0,17rem)_minmax(0,17rem)]">
        <div className="min-w-0">
          <Label className="mb-1.5 flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
            <User className="size-3.5" />
            Doctor
          </Label>
          <SearchableFilterCombobox
            options={doctorOptions}
            value={filters.doctorId}
            allLabel="All doctors"
            searchPlaceholder="Search doctor…"
            emptyEntityLabel="doctors"
            onChange={(doctorId) => onChange({ doctorId, sessionId: 'all' })}
          />
        </div>

        <div className="min-w-0">
          <Label className="mb-1.5 flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
            <Clock className="size-3.5" />
            Consultation Session
          </Label>
          <SearchableFilterCombobox
            options={sessionComboboxOptions}
            value={filters.sessionId}
            allLabel="All sessions"
            searchPlaceholder={!doctorSelected ? 'Search doctor, date or time…' : 'Search date or time…'}
            emptyEntityLabel="sessions"
            onChange={handleSessionChange}
          />
        </div>
      </div>

      {/* Right: date range, conditional reset, and refresh */}
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1 sm:w-60 sm:flex-none">
          <Label className="mb-1.5 flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
            <Calendar className="size-3.5" />
            Date Range
          </Label>
          <DateRangePicker
            value={{ from: filters.from, to: filters.to }}
            onChange={handleDateRangeChange}
            disabled={loading}
            align="end"
            triggerClassName={BRIGHT_BLUE_FILTER_PILL}
          />
        </div>

        {isDirty ? (
          <ResetButton
            onClick={onReset}
            disabled={loading}
            title="Reset filters"
            aria-label="Reset filters"
            className={BRIGHT_BLUE_FILTER_PILL}
          />
        ) : null}

        <RefreshButton
          onClick={onRefresh}
          refreshing={refreshing}
          disabled={loading}
          className={BRIGHT_BLUE_FILTER_PILL}
        />
      </div>
    </div>
  );
}
