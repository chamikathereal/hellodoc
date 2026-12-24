import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DoctorAvatar } from '@/components/doctor-avatar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ConsultationSession } from '@/lib/clinic-types';
import {
  addDaysIso,
  clinicTodayIso,
  formatSessionDate,
  formatSessionTime,
  startOfWeekIso,
  weekDates,
} from '../utils/session-formatters';
import { buildDoctorColorMap, getSessionDoctorTone } from '../utils/doctor-colors';
import { SessionStatusBadge } from './SessionStatusBadge';

/** Paused sessions are still in progress, so a doctor's own calendar shows them as Open (as the status filter does). */
function ownSessionStatus(status: string) {
  return status === 'PAUSED' ? 'OPEN' : status;
}

export function SessionsCalendarView({
  sessions,
  weekStart,
  onWeekChange,
  onCreateDate,
  onSelectSession,
  ownSessions = false,
}: {
  sessions: ConsultationSession[];
  weekStart: string;
  onWeekChange: (weekStart: string) => void;
  onCreateDate?: (date: string) => void;
  onSelectSession?: (sessionId: string) => void;
  /** Signed-in doctor's calendar: show only the session date, time and status. */
  ownSessions?: boolean;
}) {
  const today = clinicTodayIso();
  const days = weekDates(weekStart);
  const byDate = new Map<string, ConsultationSession[]>();
  for (const session of sessions) {
    const list = byDate.get(session.localDate) ?? [];
    list.push(session);
    byDate.set(session.localDate, list);
  }

  const weekLabel = `${days[0]} → ${days[6]}`;
  const doctorColorMap = ownSessions ? new Map<string, string>() : buildDoctorColorMap(sessions);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-foreground">Week view</p>
          <p className="text-xs text-muted-foreground">{weekLabel} · Asia/Colombo</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onWeekChange(addDaysIso(weekStart, -7))}
            aria-label="Previous week"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onWeekChange(startOfWeekIso(today))}
          >
            Today
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onWeekChange(addDaysIso(weekStart, 7))}
            aria-label="Next week"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      {/* Desktop week grid (horizontally scrollable if columns need more room) */}
      <div className="hidden overflow-x-auto pb-2 xl:block">
        <div className="grid grid-cols-[repeat(7,minmax(170px,1fr))] gap-2.5">
          {days.map((date) => {
            const daySessions = byDate.get(date) ?? [];
            const isToday = date === today;
            return (
              <div
                key={date}
                className={cn(
                  'flex min-h-44 flex-col rounded-lg border bg-card p-2.5 text-card-foreground',
                  isToday && 'border-primary/40 ring-1 ring-primary/20',
                )}
              >
                <div className="mb-2 flex shrink-0 items-center justify-between gap-1">
                  <p className="text-xs font-semibold text-foreground">
                    {new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                    })}
                  </p>
                  {onCreateDate ? (
                    <button
                      type="button"
                      className="text-[10px] font-medium text-primary hover:underline"
                      onClick={() => onCreateDate(date)}
                    >
                      + Add
                    </button>
                  ) : null}
                </div>
                <div className="max-h-60 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
                  {daySessions.length === 0 ? (
                    <p className="px-1 py-6 text-center text-[11px] text-muted-foreground">No sessions</p>
                  ) : (
                    daySessions.map((session) => (
                      <button
                        key={session.id}
                        type="button"
                        disabled={!onSelectSession}
                        onClick={() => onSelectSession?.(session.id)}
                        className={cn(
                          'block w-full rounded-md border px-2 py-1.5 text-left text-xs transition-colors',
                          !ownSessions
                            ? getSessionDoctorTone(session, doctorColorMap)
                            : session.status === 'CANCELLED'
                              ? 'border-destructive/20 bg-destructive/10 opacity-80'
                              : undefined,
                          onSelectSession && 'cursor-pointer',
                        )}
                      >
                        <div className="flex items-center gap-1.5">
                          {!ownSessions ? (
                            <DoctorAvatar
                              doctorId={session.doctorId}
                              displayName={session.doctorDisplayName ?? 'Doctor'}
                              className="size-5 shrink-0"
                            />
                          ) : null}
                          <p
                            className="truncate font-medium text-foreground"
                            title={ownSessions ? undefined : (session.doctorDisplayName ?? undefined)}
                          >
                            {ownSessions
                              ? formatSessionDate(session.localDate, session.timezone)
                              : session.doctorDisplayName}
                          </p>
                        </div>
                        <p className="mt-1 whitespace-nowrap text-[11px] tabular-nums text-muted-foreground">
                          {formatSessionTime(session.startAt, session.endAt, session.timezone)}
                        </p>
                        <div className="mt-1.5">
                          <SessionStatusBadge
                            status={ownSessions ? ownSessionStatus(session.status) : session.status}
                          />
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile / tablet agenda (one column on phones, two on tablets) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:hidden">
        {days.map((date) => {
          const daySessions = byDate.get(date) ?? [];
          return (
            <div key={date} className="rounded-lg border bg-card text-card-foreground p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold">
                  {new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'short',
                  })}
                </p>
                {onCreateDate ? (
                  <button
                    type="button"
                    className="text-xs text-primary hover:underline"
                    onClick={() => onCreateDate(date)}
                  >
                    + Add
                  </button>
                ) : null}
              </div>
              {daySessions.length === 0 ? (
                <p className="text-xs text-muted-foreground">No sessions</p>
              ) : (
                <div className="space-y-2">
                  {daySessions.map((session) => (
                    <button
                      key={session.id}
                      type="button"
                      disabled={!onSelectSession}
                      onClick={() => onSelectSession?.(session.id)}
                      className={cn(
                        'flex w-full items-start justify-between gap-2 rounded-md border px-3 py-2 text-left',
                        onSelectSession && 'hover:bg-muted/50 cursor-pointer',
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {!ownSessions ? (
                          <DoctorAvatar
                            doctorId={session.doctorId}
                            displayName={session.doctorDisplayName ?? 'Doctor'}
                            size="sm"
                            className="shrink-0"
                          />
                        ) : null}
                        <div className="min-w-0">
                          <p className="text-sm font-medium break-words">
                            {ownSessions
                              ? formatSessionDate(session.localDate, session.timezone)
                              : session.doctorDisplayName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatSessionTime(session.startAt, session.endAt, session.timezone)}
                          </p>
                        </div>
                      </div>
                      <SessionStatusBadge
                        status={ownSessions ? ownSessionStatus(session.status) : session.status}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
