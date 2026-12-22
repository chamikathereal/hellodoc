import { Building2, CheckCircle2, DollarSign, Hourglass, Stethoscope, Users } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn, formatCompactMoney } from '@/lib/utils';
import { LIQUID_GLASS_CARD } from '../glass';
import type { DashboardKpis } from '../types';

interface DashboardKpiGridProps {
  kpis: DashboardKpis;
  loading?: boolean;
}

export function DashboardKpiGrid({ kpis }: DashboardKpiGridProps) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
      {/* 1. Patient Visits */}
      <Card className={cn(LIQUID_GLASS_CARD, 'col-span-2 sm:col-span-1 border-teal-500/20 bg-linear-to-br from-teal-500/12 via-white/75 to-white/65 dark:from-teal-500/15 dark:via-slate-900/60 dark:to-slate-900/50')}>
        <CardContent className="p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Patient Visits
            </span>
            <div className="flex size-8 sm:size-9 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 shadow-inner dark:text-teal-400">
              <Users className="size-3.5 sm:size-4" />
            </div>
          </div>

          <div className="mt-2 sm:mt-3 flex items-baseline justify-between gap-2">
            <div className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">
              {kpis.totalAppointments}
            </div>
          </div>

          <div className="mt-3 sm:mt-4 flex flex-wrap items-center gap-1.5 pt-2.5 sm:pt-3 border-t border-border/50 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/12 px-2 py-0.5 text-[11px] font-medium text-teal-700 dark:text-teal-300">
              <CheckCircle2 className="size-3" />
              {kpis.completedAppointments} Done
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/12 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300">
              <Hourglass className="size-3" />
              {kpis.waitingAppointments} Waiting
            </span>
            {kpis.cancelledAppointments > 0 ? (
              <span className="rounded-full bg-rose-500/12 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                {kpis.cancelledAppointments} Cancelled
              </span>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* 2. Total Collected Revenue */}
      <Card className={cn(LIQUID_GLASS_CARD, 'border-emerald-500/20 bg-linear-to-br from-emerald-500/12 via-white/75 to-white/65 dark:from-emerald-500/15 dark:via-slate-900/60 dark:to-slate-900/50')}>
        <CardContent className="p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider leading-tight">
              Collections (LKR)
            </span>
            <div className="flex size-8 sm:size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 shadow-inner dark:text-emerald-400">
              <DollarSign className="size-3.5 sm:size-4" />
            </div>
          </div>

          <div className="mt-2 sm:mt-3 flex flex-wrap items-baseline justify-between gap-1">
            {(() => {
              const invoicedNum = parseFloat(kpis.totalInvoiced) || 0;
              const dueNum = parseFloat(kpis.outstandingBalance) || 0;
              const combinedTotal = invoicedNum + dueNum;
              return (
                <div
                  className="text-xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums"
                  title={`LKR ${combinedTotal.toFixed(2)}`}
                >
                  {formatCompactMoney(combinedTotal)}
                </div>
              );
            })()}
          </div>

          <div className="mt-3 sm:mt-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 pt-2.5 sm:pt-3 border-t border-border/60 text-[11px] sm:text-xs text-muted-foreground">
            <span>
              Invoiced:{' '}
              <strong className="text-foreground" title={`LKR ${kpis.totalInvoiced}`}>
                {formatCompactMoney(kpis.totalInvoiced)}
              </strong>
            </span>
            <span>
              Due:{' '}
              <strong
                className={cn(parseFloat(kpis.outstandingBalance) > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-foreground')}
                title={`LKR ${kpis.outstandingBalance}`}
              >
                {formatCompactMoney(kpis.outstandingBalance)}
              </strong>
            </span>
          </div>
        </CardContent>
      </Card>

      {/* 3. Doctor Consultation Fee (LKR) */}
      <Card className={cn(LIQUID_GLASS_CARD, 'border-sky-500/20 bg-linear-to-br from-sky-500/12 via-white/75 to-white/65 dark:from-sky-500/15 dark:via-slate-900/60 dark:to-slate-900/50')}>
        <CardContent className="p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider leading-tight">
              Doctor Consultation Fee (LKR)
            </span>
            <div className="flex size-8 sm:size-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 shadow-inner dark:text-sky-400">
              <Stethoscope className="size-3.5 sm:size-4" />
            </div>
          </div>

          <div className="mt-2 sm:mt-3 flex items-baseline justify-between">
            <div
              className="text-xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums"
              title={`LKR ${kpis.doctorConsultationFee}`}
            >
              {formatCompactMoney(kpis.doctorConsultationFee)}
            </div>
          </div>

          <div className="mt-3 sm:mt-4 flex items-center justify-between pt-2.5 sm:pt-3 border-t border-border/50 text-[11px] sm:text-xs text-muted-foreground">
            <span>Consultation charges</span>
          </div>
        </CardContent>
      </Card>

      {/* 4. Clinic / Facility Fee (LKR) */}
      <Card className={cn(LIQUID_GLASS_CARD, 'border-indigo-500/20 bg-linear-to-br from-indigo-500/12 via-white/75 to-white/65 dark:from-indigo-500/15 dark:via-slate-900/60 dark:to-slate-900/50')}>
        <CardContent className="p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider leading-tight">
              Clinic / Facility Fee (LKR)
            </span>
            <div className="flex size-8 sm:size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600 shadow-inner dark:text-indigo-400">
              <Building2 className="size-3.5 sm:size-4" />
            </div>
          </div>

          <div className="mt-2 sm:mt-3 flex items-baseline justify-between">
            <div
              className="text-xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums"
              title={`LKR ${kpis.clinicFacilityFee}`}
            >
              {formatCompactMoney(kpis.clinicFacilityFee)}
            </div>
          </div>

          <div className="mt-3 sm:mt-4 flex items-center justify-between pt-2.5 sm:pt-3 border-t border-border/60 text-[11px] sm:text-xs text-muted-foreground">
            <span>Facility &amp; registration fees</span>
          </div>
        </CardContent>
      </Card>

    </div>
  );
}
