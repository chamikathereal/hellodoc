import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarDays, Clock, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { SessionsCalendarView } from '@/features/sessions/components/SessionsCalendarView';
import {
  addDaysIso,
  clinicTodayIso,
  startOfWeekIso,
} from '@/features/sessions/utils/session-formatters';
import { api, ApiError } from '@/lib/api';
import type { ConsultationSession } from '@/lib/clinic-types';

/** Doctor's own consultation sessions in a week calendar that can be moved between weeks. */
export function DoctorCalendarPage() {
  const navigate = useNavigate();
  const [weekStart, setWeekStart] = useState(() => startOfWeekIso(clinicTodayIso()));
  const [sessions, setSessions] = useState<ConsultationSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      status: 'ALL',
      from: weekStart,
      to: addDaysIso(weekStart, 6),
      limit: '200',
    });
    api<{ items: ConsultationSession[] }>(`/doctor/sessions?${params}`)
      .then((res) => {
        if (!cancelled) setSessions(res.items);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Failed to load sessions');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [weekStart]);

  const activeSessions = sessions.filter((s) => s.status !== 'CANCELLED');
  const activeCount = activeSessions.length;
  const openOrScheduledCount = activeSessions.filter(
    (s) => s.status === 'OPEN' || s.status === 'PAUSED' || s.status === 'SCHEDULED',
  ).length;
  const totalCapacity = activeSessions.reduce((sum, s) => sum + (s.capacity ?? 0), 0);

  return (
    <div className="space-y-4 md:space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl md:text-3xl">
            My calendar
          </h1>
          <p className="mt-0.5 hidden text-sm text-muted-foreground sm:block">
            Your consultation session dates, times and status. Use the arrows to move between weeks.
          </p>
        </div>
        <Button
          asChild
          size="sm"
          className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]! shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
        >
          <Link to="/doctor/worklist">
            Today&apos;s Worklist
            <ArrowRight className="ml-1.5 size-3.5" />
          </Link>
        </Button>
      </div>

      {/* Compact Weekly Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card
          className="rounded-3xl border border-white/30 text-[var(--doctor-hero-fg,#FFFFFF)] ring-1 ring-white/20 backdrop-blur-xl"
          style={{
            background: 'var(--doctor-hero-bg, linear-gradient(135deg, #2563EB 0%, #2563EB 50%, #0EA5E9 100%))',
            boxShadow: 'var(--doctor-hero-shadow, 0 12px 30px rgba(37, 99, 235, 0.22))',
          }}
        >
          <CardContent className="flex items-center justify-between gap-3 px-4 py-3.5">
            <div>
              <p className="text-[11px] font-medium opacity-85">Sessions This Week</p>
              <div className="mt-0.5 text-2xl font-bold tracking-tight tabular-nums">
                {loading ? '—' : activeCount}
              </div>
            </div>
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-md">
              <CalendarDays className="size-4" />
            </div>
          </CardContent>
        </Card>

        <Card className={LIQUID_GLASS_CARD}>
          <CardContent className="flex items-center justify-between gap-3 px-4 py-3.5">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">Open &amp; Upcoming</p>
              <div className="mt-0.5 text-2xl font-bold tracking-tight text-foreground tabular-nums">
                {loading ? '—' : openOrScheduledCount}
              </div>
            </div>
            <div className={GLASS_ICON_CIRCLE}>
              <Clock className="size-4 text-[var(--doctor-accent-2-text,#0284C7)]" />
            </div>
          </CardContent>
        </Card>

        <Card className={LIQUID_GLASS_CARD}>
          <CardContent className="flex items-center justify-between gap-3 px-4 py-3.5">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">Weekly Capacity</p>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {loading ? '—' : totalCapacity}
                </span>
                <span className="text-xs text-muted-foreground">slots</span>
              </div>
            </div>
            <div className={GLASS_ICON_CIRCLE}>
              <Users className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Frosted Glass Week Calendar */}
      <Card className={LIQUID_GLASS_CARD}>
        <CardContent className="space-y-3 pt-5">
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <SessionsCalendarView
            sessions={sessions}
            weekStart={weekStart}
            onWeekChange={setWeekStart}
            onSelectSession={() => navigate('/doctor/worklist')}
            ownSessions
          />
          {loading ? <Skeleton className="h-4 w-48" /> : null}
        </CardContent>
      </Card>
    </div>
  );
}
