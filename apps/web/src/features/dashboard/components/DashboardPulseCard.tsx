import { Activity, Clock, Gauge, Users } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD, LIQUID_GLASS_SUBCARD } from '../glass';
import type { DashboardKpis } from '../types';

interface DashboardPulseCardProps {
  kpis: DashboardKpis;
  loading?: boolean;
}

export function DashboardPulseCard({ kpis, loading }: DashboardPulseCardProps) {
  const newCount = Math.max(0, kpis.newPatientsCount ?? 0);
  const returningCount = Math.max(0, kpis.returningPatientsCount ?? 0);
  const totalMix = newCount + returningCount;
  const newPct = totalMix > 0 ? Math.round((newCount / totalMix) * 100) : 0;
  const returningPct = totalMix > 0 ? 100 - newPct : 0;

  const capacityPct = Math.min(100, Math.max(0, Math.round(kpis.capacityUtilizationPct ?? 0)));
  const avgWait = Math.max(0, Math.round(kpis.averageWaitMinutes ?? 0));
  const missedCount = (kpis.cancelledAppointments ?? 0) + (kpis.noShowAppointments ?? 0);

  return (
    <Card className={`flex h-full flex-col xl:min-h-[310px] ${LIQUID_GLASS_CARD} ${loading ? 'opacity-70 transition-opacity' : ''}`}>
      <CardHeader className="pb-2.5">
        <div className="flex items-center gap-2.5">
          <div className={GLASS_ICON_CIRCLE}>
            <Activity className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
          </div>
          <div>
            <CardTitle className="text-sm font-semibold tracking-tight">Clinic Statistics</CardTitle>
            <CardDescription className="text-xs">Queue flow, wait time &amp; patient mix</CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-3 pt-0">
        {/* Top 2 operational metrics */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className={`p-2.5 ${LIQUID_GLASS_SUBCARD}`}>
            <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
              <span>Avg. Wait</span>
              <Clock className="size-3.5 text-[var(--doctor-accent-2-text,#0284C7)]" />
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-lg font-bold tracking-tight text-foreground tabular-nums">
                {avgWait}
              </span>
              <span className="text-[11px] font-medium text-muted-foreground">min</span>
            </div>
          </div>

          <div className={`p-2.5 ${LIQUID_GLASS_SUBCARD}`}>
            <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
              <span>Capacity Used</span>
              <Gauge className="size-3.5 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="text-lg font-bold tracking-tight text-foreground tabular-nums">
                {capacityPct}%
              </span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/10">
                <div
                  className="h-full rounded-full bg-[var(--doctor-accent-hover,#1D4ED8)] transition-all duration-500"
                  style={{ width: `${capacityPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Patient Mix */}
        <div className={`p-2.5 ${LIQUID_GLASS_SUBCARD}`}>
          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
              <Users className="size-3.5 text-[var(--doctor-accent-text,#2563EB)]" />
              Patient Mix
            </span>
            <span className="font-medium text-muted-foreground tabular-nums">
              {totalMix > 0 ? `${totalMix} total` : 'No visits yet'}
            </span>
          </div>

          <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-foreground/10">
            {totalMix > 0 ? (
              <>
                {newPct > 0 ? (
                  <div
                    className="h-full bg-[var(--doctor-accent-hover,#1D4ED8)] transition-all duration-500"
                    style={{ width: `${newPct}%` }}
                  />
                ) : null}
                {returningPct > 0 ? (
                  <div
                    className="h-full bg-[var(--doctor-accent-2,#0EA5E9)] transition-all duration-500"
                    style={{ width: `${returningPct}%` }}
                  />
                ) : null}
              </>
            ) : null}
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] tabular-nums">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2 rounded-full bg-[var(--doctor-accent-hover,#1D4ED8)]" />
              New <strong className="font-semibold text-foreground">{newCount}</strong>
              {totalMix > 0 ? <span>({newPct}%)</span> : null}
            </span>
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2 rounded-full bg-[var(--doctor-accent-2,#0EA5E9)]" />
              Returning <strong className="font-semibold text-foreground">{returningCount}</strong>
              {totalMix > 0 ? <span>({returningPct}%)</span> : null}
            </span>
          </div>
        </div>

        {/* Live Queue Strip */}
        <div className="grid grid-cols-4 gap-1.5 pt-0.5 text-center tabular-nums">
          <div className="rounded-xl bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] px-1.5 py-1.5">
            <div className="text-xs font-bold text-[var(--doctor-accent-text,#2563EB)]">
              {kpis.inConsultationAppointments}
            </div>
            <div className="text-[10px] text-muted-foreground">In Room</div>
          </div>
          <div className="rounded-xl bg-[var(--doctor-accent-2,#0EA5E9)]/12 px-1.5 py-1.5">
            <div className="text-xs font-bold text-[var(--doctor-accent-2-text,#0284C7)]">
              {kpis.waitingAppointments}
            </div>
            <div className="text-[10px] text-muted-foreground">Waiting</div>
          </div>
          <div className="rounded-xl bg-emerald-500/10 px-1.5 py-1.5">
            <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
              {kpis.completedAppointments}
            </div>
            <div className="text-[10px] text-muted-foreground">Done</div>
          </div>
          <div className="rounded-xl bg-foreground/[0.04] px-1.5 py-1.5">
            <div className="text-xs font-bold text-muted-foreground">
              {missedCount}
            </div>
            <div className="text-[10px] text-muted-foreground">Missed</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
