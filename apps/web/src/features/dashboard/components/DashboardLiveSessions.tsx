import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock, ChevronLeft, ChevronRight, Play, UserCheck } from 'lucide-react';
import { DoctorAvatar } from '@/components/doctor-avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '../glass';
import type { DashboardSessionItem } from '../types';
import { formatShortChartDate } from './charts/chart-axis';

const PAGE_SIZE = 3;

const STATUS_PRIORITY: Record<string, number> = {
  OPEN: 0,
  PAUSED: 1,
  SCHEDULED: 2,
  CLOSED: 3,
  CANCELLED: 4,
};

interface DashboardLiveSessionsProps {
  sessions: DashboardSessionItem[];
}

export function DashboardLiveSessions({ sessions }: DashboardLiveSessionsProps) {
  const [page, setPage] = useState(1);

  const sortedSessions = useMemo(() => {
    return [...sessions].sort((a, b) => {
      const rankA = STATUS_PRIORITY[a.status] ?? 5;
      const rankB = STATUS_PRIORITY[b.status] ?? 5;
      return rankA - rankB;
    });
  }, [sessions]);

  useEffect(() => {
    setPage(1);
  }, [sessions]);

  const totalPages = Math.max(1, Math.ceil(sortedSessions.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const visibleSessions = sortedSessions.slice(startIndex, startIndex + PAGE_SIZE);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'OPEN':
        return (
          <Badge tone="active" className="shrink-0 whitespace-nowrap">
            LIVE OPEN
          </Badge>
        );
      case 'SCHEDULED':
        return (
          <Badge tone="default" className="shrink-0 whitespace-nowrap">
            SCHEDULED
          </Badge>
        );
      case 'PAUSED':
        return (
          <Badge tone="pending" className="shrink-0 whitespace-nowrap">
            PAUSED
          </Badge>
        );
      case 'CLOSED':
      case 'CANCELLED':
        return (
          <Badge tone="suspended" className="shrink-0 whitespace-nowrap">
            {status}
          </Badge>
        );
      default:
        return (
          <Badge tone="default" className="shrink-0 whitespace-nowrap">
            {status}
          </Badge>
        );
    }
  };

  return (
    <Card className={LIQUID_GLASS_CARD}>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2.5">
          <div className={GLASS_ICON_CIRCLE}>
            <CalendarClock className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
          </div>
          <div>
            <CardTitle className="text-base font-semibold">Active &amp; Upcoming Sessions</CardTitle>
            <CardDescription>Live consultation capacity and queue progress</CardDescription>
          </div>
        </div>
        <Button
          asChild
          variant="outline"
          size="sm"
          className="h-8 shrink-0 cursor-pointer rounded-full border-white/70 bg-white/70 text-xs backdrop-blur-md dark:border-white/15 dark:bg-white/10"
        >
          <Link to="/sessions">
            All Sessions
            <ArrowRight className="ml-1.5 size-3.5" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent className="flex flex-col justify-between gap-3 pt-1">
        {sortedSessions.length === 0 ? (
          <div className="flex h-36 flex-col items-center justify-center rounded-xl border border-dashed border-border p-6 text-center">
            <CalendarClock className="mb-2 size-8 text-muted-foreground/60" />
            <p className="text-sm font-medium text-foreground">No sessions scheduled for this period</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Create consultation sessions to start booking patients.
            </p>
            <Button asChild size="sm" className="mt-3 rounded-full text-xs">
              <Link to="/sessions">Create Session</Link>
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-border/50">
            {visibleSessions.map((session) => {
              const bookedPct =
                session.capacity > 0 ? Math.round((session.bookedCount / session.capacity) * 100) : 0;
              const isFull = bookedPct >= 100;
              const shortDate = /^\d{4}-\d{2}-\d{2}$/.test(session.localDate)
                ? formatShortChartDate(session.localDate)
                : session.localDate;

              return (
                <div
                  key={session.id}
                  className="-mx-2 space-y-2 rounded-xl px-2 py-2.5 transition-colors hover:bg-black/[0.03] first:pt-1 last:pb-1 dark:hover:bg-white/[0.04]"
                >
                  {/* Row 1: Doctor + Date/Time + Status Badge */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <DoctorAvatar
                        doctorId={session.doctorId}
                        displayName={session.doctorName}
                        size="sm"
                        className="shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {session.doctorName}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                          <CalendarClock className="size-3 shrink-0" />
                          <span>{shortDate}</span>
                          <span>·</span>
                          <span className="truncate">{session.timeRange}</span>
                        </div>
                      </div>
                    </div>

                    {getStatusBadge(session.status)}
                  </div>

                  {/* Row 2: Capacity bar + Seen count + Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pl-10">
                    <div className="flex items-center gap-3 text-xs tabular-nums">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-foreground/[0.07] sm:w-24">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all duration-500',
                              isFull ? 'bg-amber-500' : 'bg-[var(--doctor-accent-hover,#1D4ED8)]',
                            )}
                            style={{ width: `${Math.min(100, bookedPct)}%` }}
                          />
                        </div>
                        <span className="font-semibold text-foreground">
                          {session.bookedCount}/{session.capacity}
                        </span>
                        <span className="text-[11px] text-muted-foreground">({bookedPct}%)</span>
                      </div>

                      <span className="text-[11px] text-muted-foreground">
                        <UserCheck className="mr-1 inline size-3 text-emerald-500" />
                        {session.completedCount} seen
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button asChild variant="ghost" size="sm" className="h-7 rounded-full px-2.5 text-xs">
                        <Link to={`/sessions?detail=${session.id}`}>Details</Link>
                      </Button>
                      <Button
                        asChild
                        size="sm"
                        className="h-7 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3 text-xs font-medium text-[var(--doctor-accent-fg,#FFFFFF)]! hover:bg-[var(--doctor-accent-hover,#1D4ED8)] hover:text-[var(--doctor-accent-fg,#FFFFFF)]!"
                      >
                        <Link to={`/sessions/${session.id}/queue`}>
                          <Play className="mr-1 size-3" />
                          Live Queue
                        </Link>
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-border/60 pt-3 text-xs text-muted-foreground">
            <span className="tabular-nums">
              Showing {startIndex + 1}–{Math.min(startIndex + PAGE_SIZE, sortedSessions.length)} of{' '}
              {sortedSessions.length}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 rounded-full px-2.5 text-xs"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
              >
                <ChevronLeft className="size-3.5" />
                Prev
              </Button>
              <span className="px-1.5 font-medium text-foreground tabular-nums">
                {safePage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 rounded-full px-2.5 text-xs"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
              >
                Next
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
