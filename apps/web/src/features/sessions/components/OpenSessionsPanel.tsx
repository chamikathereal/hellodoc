import { Link } from 'react-router-dom';
import { ListOrdered } from 'lucide-react';
import { DoctorAvatar } from '@/components/doctor-avatar';
import { HelloDocPatternOverlay } from '@/components/hellodoc-pattern-overlay';
import { Button } from '@/components/ui/button';
import { formatSessionDate, formatSessionTime } from '../utils/session-formatters';
import type { SessionRow } from './SessionsDataTable';
import { SessionStatusBadge } from './SessionStatusBadge';

/** Open (in-progress) sessions, each with a direct link to its queue management board. */
export function OpenSessionsPanel({
  sessions,
  onSelectSession,
}: {
  sessions: SessionRow[];
  onSelectSession?: (sessionId: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-semibold text-foreground">Open sessions ({sessions.length})</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {sessions.map((session) => (
          <div
            key={session.id}
            className="relative flex flex-col gap-3 overflow-hidden rounded-3xl border border-emerald-500/35 bg-white/55 p-4 text-card-foreground shadow-[0_8px_28px_rgba(16,185,129,0.08)] backdrop-blur-xl dark:bg-slate-900/50"
          >
            <HelloDocPatternOverlay className="opacity-45" />
            <div className="relative z-10 flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <DoctorAvatar
                  doctorId={session.doctorId}
                  displayName={session.doctorDisplayName ?? 'Doctor'}
                  className="size-9 shrink-0"
                />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-foreground" title={session.doctorDisplayName ?? undefined}>
                    {session.doctorDisplayName}
                  </p>
                  {session.specialization ? (
                    <p className="truncate text-xs text-muted-foreground">{session.specialization}</p>
                  ) : null}
                </div>
              </div>
              <SessionStatusBadge status={session.status} />
            </div>
            <div className="relative z-10 text-sm">
              <p>{formatSessionDate(session.localDate)}</p>
              <p className="text-muted-foreground">
                {formatSessionTime(session.startAt, session.endAt, session.timezone)} · {session.capacity} patients
              </p>
            </div>
            <div className="relative z-10 mt-auto flex flex-wrap gap-2">
              <Button
                asChild
                type="button"
                size="sm"
                className="h-8 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-3.5 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]! hover:bg-[var(--doctor-accent-hover,#1D4ED8)] hover:text-white!"
              >
                <Link to={`/sessions/${session.id}/queue`}>
                  <ListOrdered className="size-3.5" />
                  Manage queue
                </Link>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 cursor-pointer rounded-full border-white/80 bg-white/70 px-3.5 text-xs font-semibold backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                onClick={() => onSelectSession?.(session.id)}
              >
                Details
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
