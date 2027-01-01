import { useEffect, useState } from 'react';
import { CalendarDays, Filter, LayoutGrid, List, Search } from 'lucide-react';
import { ResetButton } from '@/components/action-buttons';
import { Button } from '@/components/ui/button';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { GLASS_ICON_CIRCLE } from '@/features/dashboard/glass';
import type { Doctor } from '@/lib/clinic-types';
import type { SessionFilters, SessionStatusFilter, SessionViewMode } from '../hooks/useSessionFilters';

type Props = {
  filters: SessionFilters;
  doctors: Doctor[];
  onChange: (patch: Partial<SessionFilters>) => void;
  onReset: () => void;
};

function FilterFields({
  filters,
  doctors,
  onChange,
  searchDraft,
  setSearchDraft,
}: {
  filters: SessionFilters;
  doctors: Doctor[];
  onChange: (patch: Partial<SessionFilters>) => void;
  searchDraft: string;
  setSearchDraft: (v: string) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5 xl:items-end">
      <div className="xl:col-span-2">
        <Label htmlFor="session-search">Search</Label>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="session-search"
            className="h-9 rounded-full border-white/80 bg-white/70 pl-9 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
            placeholder="Search by doctor name…"
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
          />
        </div>
      </div>
      <div>
        <Label>Doctor</Label>
        <Select
          value={filters.doctorId || 'all'}
          onValueChange={(v) => onChange({ doctorId: v === 'all' ? '' : v })}
        >
          <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55">
            <SelectValue placeholder="All doctors" />
          </SelectTrigger>
          <SelectContent className="rounded-2xl border-white/80 bg-white/90 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
            <SelectItem value="all" className="rounded-xl">All doctors</SelectItem>
            {doctors.map((d) => (
              <SelectItem key={d.id} value={d.id} className="rounded-xl">
                {d.displayName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label htmlFor="session-date-range">Date Range</Label>
        <DateRangePicker
          id="session-date-range"
          value={{ from: filters.from, to: filters.to }}
          align="start"
          className="w-full"
          triggerClassName="rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
          onChange={(next) => onChange({ from: next.from, to: next.to })}
        />
      </div>
      <div>
        <Label>Status</Label>
        <Select
          value={filters.status}
          onValueChange={(v) => onChange({ status: v as SessionStatusFilter })}
        >
          <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="rounded-2xl border-white/80 bg-white/90 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
            <SelectItem value="ALL" className="rounded-xl">All statuses</SelectItem>
            <SelectItem value="SCHEDULED" className="rounded-xl">Scheduled</SelectItem>
            <SelectItem value="OPEN" className="rounded-xl">Open</SelectItem>
            <SelectItem value="CLOSED" className="rounded-xl">Closed</SelectItem>
            <SelectItem value="CANCELLED" className="rounded-xl">Cancelled</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

export function SessionsToolbar({ filters, doctors, onChange, onReset }: Props) {
  const [searchDraft, setSearchDraft] = useState(filters.q);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => setSearchDraft(filters.q), [filters.q]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (searchDraft !== filters.q) onChange({ q: searchDraft });
    }, 250);
    return () => window.clearTimeout(handle);
  }, [searchDraft, filters.q, onChange]);

  const setView = (view: SessionViewMode) => onChange({ view });

  const handleReset = () => {
    setSearchDraft('');
    onReset();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={GLASS_ICON_CIRCLE}>
            <CalendarDays className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">All sessions</h2>
            <p className="text-xs text-muted-foreground">
              Filter, sort and review consultation periods.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden items-center gap-1 rounded-full border border-white/75 bg-white/55 p-1 backdrop-blur-sm md:flex dark:border-white/12 dark:bg-white/[0.06]">
            <Button
              type="button"
              size="sm"
              variant={filters.view === 'list' ? 'default' : 'ghost'}
              className={
                filters.view === 'list'
                  ? 'h-7 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] hover:bg-[var(--doctor-accent-hover,#1D4ED8)]'
                  : 'h-7 rounded-full px-3 text-xs'
              }
              onClick={() => setView('list')}
            >
              <List className="size-3.5" />
              List
            </Button>
            <Button
              type="button"
              size="sm"
              variant={filters.view === 'calendar' ? 'default' : 'ghost'}
              className={
                filters.view === 'calendar'
                  ? 'h-7 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] hover:bg-[var(--doctor-accent-hover,#1D4ED8)]'
                  : 'h-7 rounded-full px-3 text-xs'
              }
              onClick={() => setView('calendar')}
            >
              <LayoutGrid className="size-3.5" />
              Calendar
            </Button>
          </div>
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger asChild>
              <Button type="button" variant="secondary" size="sm" className="rounded-full md:hidden">
                <Filter className="size-4" />
                Filters
              </Button>
            </SheetTrigger>
            <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Session filters</SheetTitle>
              </SheetHeader>
              <div className="mt-4 space-y-4">
                <FilterFields
                  filters={filters}
                  doctors={doctors}
                  onChange={onChange}
                  searchDraft={searchDraft}
                  setSearchDraft={setSearchDraft}
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    className="flex-1"
                    onClick={() => setSheetOpen(false)}
                  >
                    Done
                  </Button>
                  <ResetButton onClick={handleReset} />
                </div>
              </div>
            </SheetContent>
          </Sheet>
          <ResetButton onClick={handleReset} className="rounded-full" />
        </div>
      </div>

      <div className="hidden md:block">
        <FilterFields
          filters={filters}
          doctors={doctors}
          onChange={onChange}
          searchDraft={searchDraft}
          setSearchDraft={setSearchDraft}
        />
      </div>

      <div className="flex items-center gap-1 rounded-full border border-white/75 bg-white/55 p-1 backdrop-blur-sm md:hidden dark:border-white/12 dark:bg-white/[0.06]">
        <Button
          type="button"
          size="sm"
          className={
            filters.view === 'list'
              ? 'h-8 flex-1 rounded-full bg-[var(--doctor-accent,#2563EB)] text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] hover:bg-[var(--doctor-accent-hover,#1D4ED8)]'
              : 'h-8 flex-1 rounded-full text-xs'
          }
          variant={filters.view === 'list' ? 'default' : 'ghost'}
          onClick={() => setView('list')}
        >
          <List className="size-4" />
          List
        </Button>
        <Button
          type="button"
          size="sm"
          className={
            filters.view === 'calendar'
              ? 'h-8 flex-1 rounded-full bg-[var(--doctor-accent,#2563EB)] text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] hover:bg-[var(--doctor-accent-hover,#1D4ED8)]'
              : 'h-8 flex-1 rounded-full text-xs'
          }
          variant={filters.view === 'calendar' ? 'default' : 'ghost'}
          onClick={() => setView('calendar')}
        >
          <LayoutGrid className="size-4" />
          Calendar
        </Button>
      </div>
    </div>
  );
}
