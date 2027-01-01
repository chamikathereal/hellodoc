import { Building2, CheckCircle2, DollarSign, Hourglass, Stethoscope, Users } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn, formatCompactMoney } from '@/lib/utils';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '../glass';
import type { DashboardKpis } from '../types';

interface DashboardKpiGridProps {
  kpis: DashboardKpis;
  loading?: boolean;
}

export function DashboardKpiGrid({ kpis }: DashboardKpiGridProps) {
  const invoicedNum = Math.max(0, parseFloat(kpis.totalInvoiced) || 0);
  const dueNum = Math.max(0, parseFloat(kpis.outstandingBalance) || 0);
  const combinedTotal = invoicedNum + dueNum;

  const invoicedPct = combinedTotal > 0 ? Math.round((invoicedNum / combinedTotal) * 100) : 0;
  const duePct = combinedTotal > 0 ? Math.max(0, 100 - invoicedPct) : 0;

  // 180° semi-circle half-arc geometry (gap = 32 accounts for strokeWidth=18 round caps)
  const radius = 82;
  const arcLength = Math.PI * radius; // ~257.61
  const hasBoth = invoicedNum > 0 && dueNum > 0;
  const gap = hasBoth ? 32 : 0;
  const usableArc = Math.max(0, arcLength - gap);
  const invoicedLen = combinedTotal > 0 ? (invoicedNum / combinedTotal) * usableArc : 0;
  const dueLen = combinedTotal > 0 ? (dueNum / combinedTotal) * usableArc : 0;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 xl:min-h-[310px]">
      {/* LEFT HALF OF CLUSTER: Collections Translucent Soft Azure Glass Card */}
      <Card
        className={cn(
          'flex flex-col rounded-3xl border border-sky-300/45 bg-linear-to-br from-[#3B82F6]/75 via-blue-500/72 to-sky-400/70 text-white shadow-[0_12px_30px_rgba(59,130,246,0.16)] ring-1 ring-white/35 backdrop-blur-xl transition-all duration-200 hover:shadow-[0_16px_36px_rgba(59,130,246,0.22)] sm:col-span-7',
        )}
      >
        <CardContent className="flex flex-1 flex-col justify-between p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/30 bg-white/18 text-white backdrop-blur-md">
                <DollarSign className="size-4" />
              </div>
              <span className="text-xs font-semibold tracking-wide text-white/95">
                Collections (LKR)
              </span>
            </div>
            <span className="rounded-full border border-white/25 bg-white/18 px-2.5 py-0.5 text-[11px] font-medium text-white/95 tabular-nums backdrop-blur-md">
              {invoicedPct}% Invoiced
            </span>
          </div>

          {/* Segmented Half-Arc Gauge */}
          <div className="relative mx-auto my-2 flex w-full max-w-[235px] flex-col items-center">
            <svg className="w-full overflow-visible" viewBox="0 0 220 118" aria-hidden="true">
              {/* Background Track */}
              <path
                d="M 28 104 A 82 82 0 0 1 192 104"
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="18"
                strokeLinecap="round"
              />
              {/* Invoiced Segment (Crisp Solid White) */}
              {invoicedLen > 0 ? (
                <path
                  d="M 28 104 A 82 82 0 0 1 192 104"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="18"
                  strokeLinecap="round"
                  strokeDasharray={`${invoicedLen} ${arcLength}`}
                  strokeDashoffset="0"
                  className="transition-all duration-700"
                />
              ) : null}
              {/* Due Segment (Crisp Solid Ice Cyan) */}
              {dueLen > 0 ? (
                <path
                  d="M 28 104 A 82 82 0 0 1 192 104"
                  fill="none"
                  stroke="#A5F3FC"
                  strokeWidth="18"
                  strokeLinecap="round"
                  strokeDasharray={`${dueLen} ${arcLength}`}
                  strokeDashoffset={-(invoicedLen + gap)}
                  className="transition-all duration-700"
                />
              ) : null}
            </svg>

            <div className="-mt-11 flex flex-col items-center text-center">
              <span className="text-[10px] font-semibold tracking-wider text-white/80 uppercase">
                Total
              </span>
              <span
                className="text-xl font-bold tracking-tight text-white tabular-nums sm:text-2xl"
                title={`LKR ${combinedTotal.toFixed(2)}`}
              >
                LKR {formatCompactMoney(combinedTotal)}
              </span>
            </div>
          </div>

          {/* Clean Borderless Legends */}
          <div className="mt-1 flex items-center justify-around gap-3 border-t border-white/20 pt-2.5 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="size-2.5 shrink-0 rounded-full bg-white" />
              <span className="text-white/85">Invoiced</span>
              <span
                className="font-bold text-white tabular-nums"
                title={`LKR ${kpis.totalInvoiced}`}
              >
                {formatCompactMoney(kpis.totalInvoiced)}
              </span>
              <span className="text-[11px] text-white/80 tabular-nums">({invoicedPct}%)</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="size-2.5 shrink-0 rounded-full bg-[#A5F3FC]" />
              <span className="text-white/85">Due</span>
              <span
                className="font-bold text-white tabular-nums"
                title={`LKR ${kpis.outstandingBalance}`}
              >
                {formatCompactMoney(kpis.outstandingBalance)}
              </span>
              <span className="text-[11px] text-white/80 tabular-nums">({duePct}%)</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* RIGHT HALF OF CLUSTER: 3 Stacked Frosted White KPI Tiles */}
      <div className="grid grid-rows-3 gap-2.5 sm:col-span-5">
        {/* 1. Patient Visits */}
        <Card className={LIQUID_GLASS_CARD}>
          <CardContent className="flex h-full items-center justify-between gap-2 px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-muted-foreground">Patient Visits</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <span className="text-xl font-bold tracking-tight text-foreground tabular-nums">
                  {kpis.totalAppointments}
                </span>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                  <CheckCircle2 className="size-2.5" />
                  {kpis.completedAppointments}
                </span>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                  <Hourglass className="size-2.5" />
                  {kpis.waitingAppointments}
                </span>
              </div>
            </div>
            <div className={GLASS_ICON_CIRCLE}>
              <Users className="size-4 text-blue-600 dark:text-blue-400" />
            </div>
          </CardContent>
        </Card>

        {/* 2. Doctor Fee (LKR) */}
        <Card className={LIQUID_GLASS_CARD}>
          <CardContent className="flex h-full items-center justify-between gap-2 px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-muted-foreground">Doctor Fee (LKR)</p>
              <p
                className="mt-0.5 text-xl font-bold tracking-tight text-foreground tabular-nums"
                title={`LKR ${kpis.doctorConsultationFee}`}
              >
                {formatCompactMoney(kpis.doctorConsultationFee)}
              </p>
            </div>
            <div className={GLASS_ICON_CIRCLE}>
              <Stethoscope className="size-4 text-sky-600 dark:text-sky-400" />
            </div>
          </CardContent>
        </Card>

        {/* 3. Clinic Fee (LKR) */}
        <Card className={LIQUID_GLASS_CARD}>
          <CardContent className="flex h-full items-center justify-between gap-2 px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-muted-foreground">Clinic Fee (LKR)</p>
              <p
                className="mt-0.5 text-xl font-bold tracking-tight text-foreground tabular-nums"
                title={`LKR ${kpis.clinicFacilityFee}`}
              >
                {formatCompactMoney(kpis.clinicFacilityFee)}
              </p>
            </div>
            <div className={GLASS_ICON_CIRCLE}>
              <Building2 className="size-4 text-blue-700 dark:text-blue-300" />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
