import { useMemo, useState } from 'react';
import { Calendar, Check, ChevronDown, Search, User, Clock } from 'lucide-react';
import { ResetButton } from '@/components/action-buttons';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatSessionTime } from '@/features/sessions/utils/session-formatters';
import { cn } from '@/lib/utils';
import { LIQUID_GLASS_CARD } from '../glass';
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

interface DashboardFilterBarProps {
  filters: DashboardFilters;
  onChange: (patch: Partial<DashboardFilters>) => void;
  onReset: () => void;
  doctors: DoctorOption[];
  sessions: SessionOption[];
  loading?: boolean;
}

/**
 * Date · doctor · start–end, so sessions of the same doctor on the same day can be told apart.
 * The doctor name is left out once a doctor is selected in the previous filter.
 */
function sessionLabel(s: SessionOption, showDoctor: boolean): string {
  const doctor = showDoctor ? ` · ${s.doctorDisplayName || 'Clinic'}` : '';
  const time = s.startAt && s.endAt ? ` · ${formatSessionTime(s.startAt, s.endAt)}` : '';
  return `${s.localDate}${doctor}${time}`;
}

/** Searchable session picker: matches doctor name, date or time (e.g. "Perera", "2026-11-23", "5:00 pm"). */
function SessionFilterCombobox({
  sessions,
  value,
  showDoctor,
  onChange,
}: {
  sessions: SessionOption[];
  value: string;
  showDoctor: boolean;
  onChange: (sessionId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const options = useMemo(
    () =>
      sessions.map((s) => {
        const label = sessionLabel(s, showDoctor);
        // Also match times typed without a leading zero ("5:00 pm" as well as "05:00 pm").
        const haystack = `${label} ${label.replace(/\b0(\d:)/g, '$1')}`.toLowerCase();
        return { id: s.id, label, haystack };
      }),
    [sessions, showDoctor],
  );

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
          className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-xs text-foreground shadow-xs focus:outline-hidden focus:ring-1 focus:ring-ring"
        >
          <span className="truncate">{selected ? selected.label : 'All sessions'}</span>
          <ChevronDown className="size-3.5 shrink-0 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-72 p-0"
      >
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
            placeholder={showDoctor ? 'Search doctor, date or time…' : 'Search date or time…'}
            className="h-9 w-full bg-transparent text-xs outline-hidden placeholder:text-muted-foreground"
          />
        </div>
        <div className="max-h-72 overflow-y-auto p-1" role="listbox">
          {!terms.length ? (
            <SessionOptionRow label="All sessions" active={value === 'all'} onSelect={() => select('all')} />
          ) : null}
          {filtered.map((o) => (
            <SessionOptionRow key={o.id} label={o.label} active={o.id === value} onSelect={() => select(o.id)} />
          ))}
          {terms.length && !filtered.length ? (
            <p className="px-2 py-3 text-center text-xs text-muted-foreground">No sessions match “{query.trim()}”</p>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function SessionOptionRow({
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
  doctors,
  sessions,
  loading = false,
}: DashboardFilterBarProps) {
  const activeDoctors = useMemo(
    () => doctors.filter((d) => !d.status || d.status === 'ACTIVE'),
    [doctors],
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
    <div className={cn(LIQUID_GLASS_CARD, 'p-4')}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        {/* Left: Doctor and Consultation Session */}
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:flex-1 lg:grid-cols-[minmax(0,18rem)_minmax(0,18rem)]">
          <div className="min-w-0">
            <Label className="mb-1.5 flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
              <User className="size-3.5" />
              Doctor
            </Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs text-foreground shadow-xs focus:outline-hidden focus:ring-1 focus:ring-ring"
              value={filters.doctorId}
              onChange={(e) => onChange({ doctorId: e.target.value, sessionId: 'all' })}
            >
              <option value="all">All doctors</option>
              {activeDoctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.displayName}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <Label className="mb-1.5 flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
              <Clock className="size-3.5" />
              Consultation Session
            </Label>
            <SessionFilterCombobox
              sessions={sessionOptions}
              value={filters.sessionId}
              showDoctor={!doctorSelected}
              onChange={handleSessionChange}
            />
          </div>
        </div>

        {/* Right: date range and reset */}
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1 sm:w-64 sm:flex-none">
            <Label className="mb-1.5 flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
              <Calendar className="size-3.5" />
              Date Range
            </Label>
            <DateRangePicker
              value={{ from: filters.from, to: filters.to }}
              onChange={handleDateRangeChange}
              disabled={loading}
              align="end"
            />
          </div>

          <ResetButton
            onClick={onReset}
            disabled={loading}
            title="Reset filters"
            aria-label="Reset filters"
            className="h-9"
          />
        </div>
      </div>
    </div>
  );
}
