import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { DoctorAvatar } from '@/components/doctor-avatar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { ConsultationSession } from '@/lib/clinic-types';
import {
  addMonthsIso,
  clinicTodayIso,
  formatSessionTime,
  monthGridDates,
  startOfMonthIso,
} from '../utils/session-formatters';
import { buildDoctorColorMap, getSessionDoctorTone } from '../utils/doctor-colors';
import { sessionStatusLabel } from '../utils/session-status';
import { SessionStatusBadge } from './SessionStatusBadge';

/** Sessions listed in a day cell before the rest collapse into a "+N more" link. */
const MAX_PER_DAY = 3;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function SessionsMonthView({
  sessions,
  anchorDate,
  onAnchorChange,
  onCreateDate,
  onSelectSession,
  onOpenWeek,
}: {
  sessions: ConsultationSession[];
  /** Any date inside the month to show. */
  anchorDate: string;
  onAnchorChange: (date: string) => void;
  onCreateDate: (date: string) => void;
  onSelectSession: (sessionId: string) => void;
  /** Opens the week containing this date, used by "+N more". */
  onOpenWeek?: (date: string) => void;
}) {
  const [dayModalDate, setDayModalDate] = useState<string | null>(null);
  const today = clinicTodayIso();
  const month = anchorDate.slice(0, 7);
  const days = monthGridDates(anchorDate);
  const byDate = new Map<string, ConsultationSession[]>();
  for (const session of sessions) {
    const list = byDate.get(session.localDate) ?? [];
    list.push(session);
    byDate.set(session.localDate, list);
  }
  const agendaDays = days.filter((date) => date.startsWith(month) && byDate.has(date));
  const dayModalSessions = dayModalDate ? (byDate.get(dayModalDate) ?? []) : [];
  const doctorColorMap = buildDoctorColorMap(sessions);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-foreground">Month view</p>
          <p className="text-xs text-muted-foreground">
            {new Date(`${startOfMonthIso(anchorDate)}T12:00:00`).toLocaleDateString('en-GB', {
              month: 'long',
              year: 'numeric',
            })}{' '}
            · Asia/Colombo
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onAnchorChange(addMonthsIso(anchorDate, -1))}
            aria-label="Previous month"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => onAnchorChange(today)}>
            Today
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onAnchorChange(addMonthsIso(anchorDate, 1))}
            aria-label="Next month"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      {/* Desktop month grid (wide screens only, so columns are not compressed) */}
      <div className="hidden overflow-hidden rounded-lg border xl:block">
        <div className="grid grid-cols-7 border-b bg-muted/50">
          {WEEKDAYS.map((day) => (
            <p key={day} className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
              {day}
            </p>
          ))}
        </div>
        <div className="-mr-px -mb-px grid grid-cols-7">
          {days.map((date) => {
            const daySessions = byDate.get(date) ?? [];
            const shown = daySessions.slice(0, MAX_PER_DAY);
            const hiddenCount = daySessions.length - shown.length;
            const inMonth = date.startsWith(month);
            const isToday = date === today;
            return (
              <div
                key={date}
                className={cn('min-h-28 min-w-0 border-r border-b p-1.5', !inMonth && 'bg-muted/30')}
              >
                <div className="mb-1 flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      'flex size-6 items-center justify-center rounded-full text-xs font-semibold',
                      isToday
                        ? 'bg-primary text-primary-foreground'
                        : inMonth
                          ? 'text-foreground'
                          : 'text-muted-foreground/60',
                    )}
                  >
                    {Number(date.slice(8))}
                  </span>
                  <button
                    type="button"
                    className="text-[10px] font-medium text-primary hover:underline"
                    onClick={() => onCreateDate(date)}
                    aria-label={`Add session on ${date}`}
                  >
                    + Add
                  </button>
                </div>
                <div className="space-y-1">
                  {shown.map((session) => {
                    const time = formatSessionTime(session.startAt, session.endAt, session.timezone);
                    return (
                      <button
                        key={session.id}
                        type="button"
                        onClick={() => onSelectSession(session.id)}
                        title={`${session.doctorDisplayName ?? ''} · ${time} · ${sessionStatusLabel(session.status)}`}
                        className={cn(
                          'block w-full cursor-pointer rounded border px-1.5 py-0.5 text-left text-[11px] transition-colors',
                          getSessionDoctorTone(session, doctorColorMap),
                        )}
                      >
                        <span className="flex items-center gap-1">
                          <DoctorAvatar
                            doctorId={session.doctorId}
                            displayName={session.doctorDisplayName ?? 'Doctor'}
                            className="size-4 shrink-0"
                          />
                          <span className="truncate font-medium">{session.doctorDisplayName}</span>
                        </span>
                        <span className="block truncate opacity-80">{time}</span>
                      </button>
                    );
                  })}
                  {hiddenCount > 0 ? (
                    <button
                      type="button"
                      className="cursor-pointer px-1 text-[11px] font-medium text-primary hover:underline"
                      onClick={() => {
                        if (onOpenWeek) onOpenWeek(date);
                        else setDayModalDate(date);
                      }}
                    >
                      +{hiddenCount} more
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile / tablet agenda: only the days that have sessions */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:hidden">
        {agendaDays.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground md:col-span-2">
            No sessions this month
          </p>
        ) : null}
        {agendaDays.map((date) => (
          <div key={date} className="rounded-lg border bg-card p-3 text-card-foreground">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold">
                {new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'short',
                })}
              </p>
              <button
                type="button"
                className="text-xs text-primary hover:underline"
                onClick={() => onCreateDate(date)}
              >
                + Add
              </button>
            </div>
            <div className="space-y-2">
              {(byDate.get(date) ?? []).map((session) => (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => onSelectSession(session.id)}
                  className={cn(
                    'flex w-full cursor-pointer items-start justify-between gap-2 rounded-md border px-3 py-2 text-left transition-colors',
                    getSessionDoctorTone(session, doctorColorMap),
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <DoctorAvatar
                      doctorId={session.doctorId}
                      displayName={session.doctorDisplayName ?? 'Doctor'}
                      size="sm"
                      className="shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium break-words">{session.doctorDisplayName}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatSessionTime(session.startAt, session.endAt, session.timezone)}
                      </p>
                    </div>
                  </div>
                  <SessionStatusBadge status={session.status} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* All sessions for a busy day (+N more) */}
      <Dialog
        open={Boolean(dayModalDate)}
        onOpenChange={(open) => {
          if (!open) setDayModalDate(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {dayModalDate
                ? new Date(`${dayModalDate}T12:00:00`).toLocaleDateString('en-GB', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })
                : 'Sessions'}
            </DialogTitle>
            <DialogDescription>
              {dayModalSessions.length} consultation{' '}
              {dayModalSessions.length === 1 ? 'session' : 'sessions'} scheduled. Click any session
              to view details.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
            {dayModalSessions.map((session) => (
              <button
                key={session.id}
                type="button"
                onClick={() => {
                  setDayModalDate(null);
                  onSelectSession(session.id);
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5 text-left transition-colors hover:bg-muted/50"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <DoctorAvatar
                    doctorId={session.doctorId}
                    displayName={session.doctorDisplayName ?? 'Doctor'}
                    size="sm"
                    className="shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {session.doctorDisplayName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatSessionTime(session.startAt, session.endAt, session.timezone)} · cap{' '}
                      {session.capacity}
                    </p>
                  </div>
                </div>
                <SessionStatusBadge status={session.status} />
              </button>
            ))}
          </div>
          <DialogFooter className="sm:justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                if (!dayModalDate) return;
                const d = dayModalDate;
                setDayModalDate(null);
                onCreateDate(d);
              }}
            >
              <Plus className="size-3.5" />
              Add session
            </Button>
            <Button type="button" variant="secondary" onClick={() => setDayModalDate(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
