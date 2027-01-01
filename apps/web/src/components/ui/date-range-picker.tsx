import * as React from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isValid,
  parse,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from 'date-fns';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

export interface DateRangeValue {
  from: string;
  to: string;
}

export interface DateRangePickerProps {
  value: DateRangeValue;
  onChange: (next: DateRangeValue) => void;
  disabled?: boolean;
  title?: string;
  placeholder?: string;
  className?: string;
  triggerClassName?: string;
  align?: 'start' | 'center' | 'end';
  allowClear?: boolean;
  single?: boolean;
  id?: string;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;
const YEARS = Array.from({ length: 16 }, (_, i) => 2020 + i);

function parseIsoDate(iso?: string): Date | undefined {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (
    date.getFullYear() !== y ||
    date.getMonth() !== m - 1 ||
    date.getDate() !== d
  ) {
    return undefined;
  }
  return date;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseManualInput(raw: string): Date | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  const iso = parseIsoDate(trimmed);
  if (iso) return iso;

  const formats = ['MMM d, yyyy', 'MMM dd, yyyy', 'MMMM d, yyyy', 'MM/dd/yyyy', 'M/d/yyyy', 'd MMM yyyy'];
  for (const fmt of formats) {
    const parsed = parse(trimmed, fmt, new Date());
    if (isValid(parsed) && parsed.getFullYear() >= 1900 && parsed.getFullYear() <= 2100) {
      return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
    }
  }
  return undefined;
}

function formatDisplayDate(iso?: string): string {
  const parsed = parseIsoDate(iso);
  return parsed ? format(parsed, 'MMM d, yyyy') : '';
}

function orderIsoPair(a: string, b: string): DateRangeValue {
  return a <= b ? { from: a, to: b } : { from: b, to: a };
}

export function DateRangePicker({
  value,
  onChange,
  disabled = false,
  title,
  placeholder = 'Select date range',
  className,
  triggerClassName,
  align = 'end',
  allowClear = false,
  single = false,
  id,
}: DateRangePickerProps) {
  const [open, setOpen] = React.useState(false);
  const [activeField, setActiveField] = React.useState<'from' | 'to'>('from');
  const [pendingFrom, setPendingFrom] = React.useState<string | null>(null);
  const [hoverIso, setHoverIso] = React.useState<string | null>(null);
  const [fromDraft, setFromDraft] = React.useState(() => formatDisplayDate(value.from));
  const [toDraft, setToDraft] = React.useState(() => formatDisplayDate(value.to));
  const [viewMonth, setViewMonth] = React.useState<Date>(() => parseIsoDate(value.from) ?? new Date());

  // Pointer-swipe (drag) selection refs
  const dragAnchorRef = React.useRef<string | null>(null);
  const dragCurrentRef = React.useRef<string | null>(null);
  const isDraggingRef = React.useRef(false);
  const suppressClickRef = React.useRef(false);
  const [dragPreview, setDragPreview] = React.useState<DateRangeValue | null>(null);

  React.useEffect(() => {
    if (pendingFrom !== null) return;
    setFromDraft(formatDisplayDate(value.from));
    setToDraft(formatDisplayDate(value.to));
  }, [value.from, value.to, pendingFrom]);

  React.useEffect(() => {
    if (open) {
      const anchor = parseIsoDate(value.from) ?? parseIsoDate(value.to);
      if (anchor) setViewMonth(startOfMonth(anchor));
      setActiveField('from');
      setPendingFrom(null);
      setHoverIso(null);
    } else {
      dragAnchorRef.current = null;
      dragCurrentRef.current = null;
      isDraggingRef.current = false;
      setDragPreview(null);
      setPendingFrom(null);
      setHoverIso(null);
      setFromDraft(formatDisplayDate(value.from));
      setToDraft(formatDisplayDate(value.to));
    }
  }, [open, value.from, value.to]);

  React.useEffect(() => {
    if (!open) return;
    const finishDrag = () => {
      if (isDraggingRef.current && dragAnchorRef.current && dragCurrentRef.current) {
        const next = orderIsoPair(dragAnchorRef.current, dragCurrentRef.current);
        setPendingFrom(null);
        setHoverIso(null);
        setActiveField('from');
        onChange(next);
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }
      dragAnchorRef.current = null;
      dragCurrentRef.current = null;
      isDraggingRef.current = false;
      setDragPreview(null);
    };

    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    return () => {
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
  }, [open, onChange]);

  const calendarDays = React.useMemo(() => {
    const monthStart = startOfMonth(viewMonth);
    const monthEnd = endOfMonth(viewMonth);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
    return eachDayOfInterval({ start: gridStart, end: gridEnd }).map((date) => ({
      date,
      iso: toIsoDate(date),
      dayNumber: date.getDate(),
      inCurrentMonth: date.getMonth() === viewMonth.getMonth(),
    }));
  }, [viewMonth]);

  // Effective displayed range: dragPreview > pendingFrom+hover > committed value
  const displayRange = React.useMemo<{ from: string; to: string } | null>(() => {
    if (dragPreview) return dragPreview;
    if (pendingFrom !== null) {
      return hoverIso ? orderIsoPair(pendingFrom, hoverIso) : { from: pendingFrom, to: pendingFrom };
    }
    if (!value.from && !value.to) return null;
    if (value.from && value.to) return orderIsoPair(value.from, value.to);
    const single = value.from || value.to;
    return { from: single, to: single };
  }, [dragPreview, pendingFrom, hoverIso, value.from, value.to]);

  const handleDayPointerDown = (iso: string, e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    dragAnchorRef.current = iso;
    dragCurrentRef.current = iso;
    isDraggingRef.current = false;
  };

  const handleDayPointerEnter = (iso: string) => {
    setHoverIso(iso);
    const anchor = dragAnchorRef.current;
    if (!anchor) return;
    if (iso !== anchor) {
      isDraggingRef.current = true;
    }
    if (isDraggingRef.current) {
      dragCurrentRef.current = iso;
      setDragPreview(orderIsoPair(anchor, iso));
    }
  };

  const handleGridPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragAnchorRef.current) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const dayBtn = el?.closest<HTMLElement>('[data-iso]');
    const iso = dayBtn?.dataset.iso;
    if (iso) {
      handleDayPointerEnter(iso);
    }
  };

  const handleDayClick = (iso: string) => {
    if (suppressClickRef.current) return;

    if (single) {
      setPendingFrom(null);
      setHoverIso(null);
      onChange({ from: iso, to: iso });
      setOpen(false);
      return;
    }

    if (pendingFrom !== null) {
      setPendingFrom(null);
      setHoverIso(null);
      setActiveField('from');
      onChange(orderIsoPair(pendingFrom, iso));
      return;
    }

    if (activeField === 'to' && value.from) {
      setActiveField('from');
      onChange(orderIsoPair(value.from, iso));
      return;
    }

    // First click starts pending selection
    setPendingFrom(iso);
    setFromDraft(formatDisplayDate(iso));
    setToDraft('');
    setActiveField('to');
  };

  const commitManualField = (field: 'from' | 'to') => {
    const raw = field === 'from' ? fromDraft : toDraft;
    if (!raw.trim()) {
      if (allowClear) {
        setPendingFrom(null);
        onChange({
          from: field === 'from' ? '' : value.from,
          to: field === 'to' ? '' : value.to,
        });
      } else {
        setFromDraft(formatDisplayDate(value.from));
        setToDraft(formatDisplayDate(value.to));
      }
      return;
    }

    const parsed = parseManualInput(raw);
    if (!parsed) {
      setFromDraft(formatDisplayDate(value.from));
      setToDraft(formatDisplayDate(value.to));
      return;
    }

    const iso = toIsoDate(parsed);
    setViewMonth(startOfMonth(parsed));
    setPendingFrom(null);

    const otherIso = field === 'from' ? value.to : value.from;
    if (otherIso) {
      onChange(orderIsoPair(field === 'from' ? iso : otherIso, field === 'to' ? iso : otherIso));
    } else {
      onChange(field === 'from' ? { from: iso, to: iso } : { from: iso, to: iso });
    }
  };

  const applyPreset = (fromDate: Date, toDate: Date) => {
    setPendingFrom(null);
    setHoverIso(null);
    const next = orderIsoPair(toIsoDate(fromDate), toIsoDate(toDate));
    onChange(next);
    setViewMonth(startOfMonth(fromDate));
    setActiveField('from');
    setOpen(false);
  };

  const triggerText = React.useMemo(() => {
    const f = formatDisplayDate(value.from);
    const t = formatDisplayDate(value.to);
    if (f && t) return f === t ? f : `${f} - ${t}`;
    if (f) return `${f} - …`;
    if (t) return `… - ${t}`;
    return placeholder;
  }, [value.from, value.to, placeholder]);

  const hasValue = Boolean(value.from || value.to);
  const today = new Date();
  const todayIso = toIsoDate(today);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className={cn('relative flex w-full items-center', className)}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            title={title}
            className={cn(
              'h-9 w-full justify-between gap-2 px-3 text-left text-xs font-normal shadow-xs',
              !hasValue && 'text-muted-foreground',
              allowClear && hasValue && !disabled && 'pr-8',
              triggerClassName,
            )}
          >
            <span className="truncate tabular-nums">{triggerText}</span>
            <CalendarIcon className={cn('size-3.5 shrink-0', triggerClassName ? 'opacity-85' : 'text-muted-foreground')} />
          </Button>
        </PopoverTrigger>
        {allowClear && hasValue && !disabled ? (
          <button
            type="button"
            aria-label="Clear date range"
            onClick={(e) => {
              e.stopPropagation();
              onChange({ from: '', to: '' });
            }}
            className="absolute right-8 flex size-5 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="size-3" />
          </button>
        ) : null}
      </div>

      <PopoverContent
        side="bottom"
        align={align}
        sticky="always"
        collisionPadding={12}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="max-h-[calc(100vh-24px)] w-[312px] overflow-y-auto rounded-2xl border-white/80 bg-white/95 p-0 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95"
      >
        {/* Manual date inputs */}
        <div className={cn('grid gap-2 border-b border-border p-2.5', single ? 'grid-cols-1' : 'grid-cols-2')}>
          <Input
            type="text"
            value={fromDraft}
            placeholder="Select date"
            aria-label={single ? 'Date' : 'Start date'}
            onFocus={() => setActiveField('from')}
            onChange={(e) => setFromDraft(e.target.value)}
            onBlur={() => commitManualField('from')}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitManualField('from');
              }
            }}
            className={cn(
              'h-8 rounded-full text-center text-xs tabular-nums',
              activeField === 'from' && 'border-primary ring-1 ring-primary',
            )}
          />
          {!single ? (
            <Input
              type="text"
              value={toDraft}
              placeholder="Select date"
              aria-label="End date"
              onFocus={() => setActiveField('to')}
              onChange={(e) => setToDraft(e.target.value)}
              onBlur={() => commitManualField('to')}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitManualField('to');
                }
              }}
              className={cn(
                'h-8 rounded-full text-center text-xs tabular-nums',
                activeField === 'to' && 'border-primary ring-1 ring-primary',
              )}
            />
          ) : null}
        </div>

        {/* Month / Year navigation */}
        <div className="px-3 pt-2.5 pb-1.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              aria-label="Previous month"
              onClick={() => setViewMonth((prev) => subMonths(prev, 1))}
              className="size-7 shrink-0 rounded-full"
            >
              <ChevronLeft className="size-3.5" />
            </Button>

            <div className="flex items-center gap-1.5">
              <Select
                value={String(viewMonth.getMonth())}
                onValueChange={(val) =>
                  setViewMonth(new Date(viewMonth.getFullYear(), Number(val), 1))
                }
              >
                <SelectTrigger
                  aria-label="Month"
                  className="h-7 w-auto gap-1 rounded-full border-white/80 bg-white/70 px-2.5 text-xs font-semibold text-foreground shadow-none backdrop-blur-sm hover:bg-white dark:border-white/15 dark:bg-slate-900/55"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/95 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                  {MONTHS.map((label, idx) => (
                    <SelectItem key={label} value={String(idx)} className="rounded-xl text-xs">
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={String(viewMonth.getFullYear())}
                onValueChange={(val) =>
                  setViewMonth(new Date(Number(val), viewMonth.getMonth(), 1))
                }
              >
                <SelectTrigger
                  aria-label="Year"
                  className="h-7 w-auto gap-1 rounded-full border-white/80 bg-white/70 px-2.5 text-xs font-semibold text-foreground shadow-none backdrop-blur-sm hover:bg-white dark:border-white/15 dark:bg-slate-900/55"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/95 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                  {YEARS.map((yr) => (
                    <SelectItem key={yr} value={String(yr)} className="rounded-xl text-xs">
                      {yr}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              aria-label="Next month"
              onClick={() => setViewMonth((prev) => addMonths(prev, 1))}
              className="size-7 shrink-0 rounded-full"
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 text-center">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="flex h-7 items-center justify-center text-[11px] font-medium text-muted-foreground"
              >
                {day}
              </div>
            ))}
          </div>

          {/* 7-column day grid with continuous pill range & smooth pointer swipe */}
          <div
            className="mt-0.5 grid grid-cols-7 gap-y-0.5 select-none"
            onPointerMove={handleGridPointerMove}
            onPointerLeave={() => setHoverIso(null)}
          >
            {calendarDays.map(({ iso, dayNumber, inCurrentMonth }) => {
              const isStart = displayRange ? iso === displayRange.from : false;
              const isEnd = displayRange ? iso === displayRange.to : false;
              const isInRange = displayRange
                ? iso >= displayRange.from && iso <= displayRange.to
                : false;
              const isSingle = isStart && isEnd;
              const isToday = iso === todayIso;
              const isPendingPreview = pendingFrom !== null && !dragPreview && isInRange && !isStart;

              return (
                <button
                  key={iso}
                  type="button"
                  data-iso={iso}
                  onPointerDown={(e) => handleDayPointerDown(iso, e)}
                  onPointerEnter={() => handleDayPointerEnter(iso)}
                  onClick={() => handleDayClick(iso)}
                  className={cn(
                    'relative flex h-7 w-full cursor-pointer items-center justify-center text-xs tabular-nums transition-colors select-none touch-none focus:outline-hidden focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring',
                    !inCurrentMonth && !isInRange && 'text-muted-foreground/45',
                    inCurrentMonth && !isInRange && 'text-foreground hover:rounded-full hover:bg-accent',
                    isToday && !isInRange && 'rounded-full bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] font-semibold text-[var(--doctor-accent-text,#2563EB)] ring-1 ring-[var(--doctor-accent,#2563EB)]/30',
                    // Continuous range pill styling
                    isInRange && !isPendingPreview && 'bg-primary text-primary-foreground',
                    isPendingPreview && 'bg-primary/20 text-foreground',
                    isSingle && 'rounded-full',
                    !isSingle && isStart && 'rounded-l-full',
                    !isSingle && isEnd && 'rounded-r-full',
                    isStart && 'ring-2 ring-primary/35 ring-offset-1 ring-offset-popover z-10',
                  )}
                >
                  {dayNumber}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Presets */}
        <div className="flex flex-wrap items-center justify-between gap-1 border-t border-border bg-muted/40 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="h-6 rounded-full bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] px-2.5 text-[11px] font-semibold text-[var(--doctor-accent-text,#2563EB)] hover:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]"
              onClick={() => applyPreset(today, today)}
            >
              Today
            </Button>
            {!single ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => applyPreset(subDays(today, 6), today)}
                >
                  Last 7d
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => applyPreset(startOfMonth(today), endOfMonth(today))}
                >
                  This month
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => {
                    const prev = subMonths(today, 1);
                    applyPreset(startOfMonth(prev), endOfMonth(prev));
                  }}
                >
                  Last month
                </Button>
              </>
            ) : null}
          </div>
          {allowClear && hasValue ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
              onClick={() => {
                setPendingFrom(null);
                onChange({ from: '', to: '' });
                setOpen(false);
              }}
            >
              Clear
            </Button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
