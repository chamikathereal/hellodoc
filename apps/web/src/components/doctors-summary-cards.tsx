import { useEffect, useState } from 'react';
import { CalendarCheck2, CalendarDays, Stethoscope, Users } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { clinicTodayIso } from '@/features/sessions/utils/session-formatters';
import { api } from '@/lib/api';
import type { ConsultationSession } from '@/lib/clinic-types';
import { cn } from '@/lib/utils';

type Summary = {
  totalDoctors: number;
  doctors: number;
  sessions: number;
  appointments: number;
};

const PAGE_LIMIT = 200;
const MAX_PAGES = 10;

async function fetchSummary(): Promise<Summary> {
  const today = clinicTodayIso();
  const loadSessions = async () => {
    const all: ConsultationSession[] = [];
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const params = new URLSearchParams({
        status: 'ALL',
        from: today,
        to: today,
        limit: String(PAGE_LIMIT),
        offset: String(page * PAGE_LIMIT),
      });
      const res = await api<{ items: ConsultationSession[] }>(`/clinic/sessions?${params}`, { toast: false });
      all.push(...res.items);
      if (res.items.length < PAGE_LIMIT) break;
    }
    return all;
  };
  const apptParams = new URLSearchParams({ status: 'CONFIRMED', from: today, to: today, limit: '1' });
  const [doctorsRes, allSessions, appointments] = await Promise.all([
    api<{ total: number }>('/clinic/doctors?status=ALL&limit=1', { toast: false }),
    loadSessions(),
    api<{ total: number }>(`/clinic/appointments?${apptParams}`, { toast: false }),
  ]);
  // Every session planned for today counts, including open and closed ones, but not cancelled ones.
  const sessions = allSessions.filter((s) => s.status !== 'CANCELLED');
  return {
    totalDoctors: doctorsRes.total,
    doctors: new Set(sessions.map((s) => s.doctorId)).size,
    sessions: sessions.length,
    appointments: appointments.total,
  };
}

/** Today's doctor availability and workload, shown above the doctor directory. */
export function DoctorsSummaryCards({ refreshKey }: { refreshKey: number }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchSummary()
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      .catch(() => {
        if (!cancelled) setSummary(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const cards = [
    {
      icon: Users,
      hero: true,
      iconClass: 'border border-white/25 bg-white/15 text-white backdrop-blur-md',
      label: 'Total doctors',
      value: summary?.totalDoctors,
      hint: 'Registered doctors',
    },
    {
      icon: Stethoscope,
      hero: false,
      iconClass: 'text-emerald-600 dark:text-emerald-400',
      label: 'Available today',
      value: summary?.doctors,
      hint: 'Doctors with sessions today',
    },
    {
      icon: CalendarDays,
      hero: false,
      iconClass: 'text-[var(--doctor-accent-2-text,#0284C7)]',
      label: "Today's sessions",
      value: summary?.sessions,
      hint: 'Excludes cancelled sessions',
    },
    {
      icon: CalendarCheck2,
      hero: false,
      iconClass: 'text-violet-600 dark:text-violet-400',
      label: 'Appointments',
      value: summary?.appointments,
      hint: "Booked across today's sessions",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {cards.map(({ icon: Icon, hero, iconClass, label, value, hint }) => (
        <Card
          key={label}
          className={cn(
            hero
              ? 'rounded-3xl border ring-1 ring-white/35 backdrop-blur-xl transition-all duration-200'
              : LIQUID_GLASS_CARD,
          )}
          style={
            hero
              ? {
                  background: 'var(--doctor-hero-soft-bg)',
                  borderColor: 'var(--doctor-hero-soft-border)',
                  boxShadow: 'var(--doctor-hero-soft-shadow)',
                  color: 'var(--doctor-hero-fg, #FFFFFF)',
                }
              : undefined
          }
        >
          <CardContent className="flex items-center gap-3 p-4 sm:gap-3.5 sm:p-5">
            <div
              className={cn(
                hero ? 'flex size-9 shrink-0 items-center justify-center rounded-full sm:size-10' : cn(GLASS_ICON_CIRCLE, 'sm:size-10'),
                iconClass,
              )}
            >
              <Icon className="size-4 sm:size-5" />
            </div>
            <div className="min-w-0">
              <p
                className={cn(
                  'truncate text-[11px] font-semibold uppercase tracking-wider sm:text-xs',
                  hero ? 'text-white/85' : 'text-muted-foreground',
                )}
              >
                {label}
              </p>
              {loading ? (
                <Skeleton className={cn('mt-1 h-6 w-10 sm:h-7', hero && 'bg-white/25')} />
              ) : (
                <p
                  className={cn(
                    'mt-0.5 text-lg font-bold tabular-nums leading-tight sm:text-2xl',
                    hero ? 'text-white' : 'text-foreground',
                  )}
                >
                  {value ?? '—'}
                </p>
              )}
              <p
                className={cn(
                  'mt-0.5 hidden truncate text-[11px] sm:block',
                  hero ? 'text-white/80' : 'text-muted-foreground',
                )}
              >
                {hint}
              </p>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
