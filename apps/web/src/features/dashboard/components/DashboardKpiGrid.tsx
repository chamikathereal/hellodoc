import { Building2, CheckCircle2, DollarSign, Hourglass, Stethoscope, Users } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useDoctorTheme } from '@/features/doctor/doctor-theme';
import { cn, formatCompactMoney } from '@/lib/utils';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '../glass';
import type { DashboardKpis } from '../types';

interface DashboardKpiGridProps {
  kpis: DashboardKpis;
  loading?: boolean;
}

export function DashboardKpiGrid({ kpis }: DashboardKpiGridProps) {
  const { themeId } = useDoctorTheme();
  const isLemon = themeId === 'lemon';
  const invoicedStroke = isLemon ? '#0F172A' : '#FFFFFF';
  const dueStroke =
    themeId === 'lemon'
      ? '#FFFFFF'
      : themeId === 'emerald'
        ? '#A7F3D0'
        : themeId === 'burgundy'
          ? '#FDA4AF'
          : '#A5F3FC';
  const trackStroke = isLemon ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.22)';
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
      {/* LEFT HALF OF CLUSTER: Collections Themed Soft Glass Hero Card */}
      <Card
        className="flex flex-col rounded-3xl border ring-1 ring-white/35 backdrop-blur-xl transition-all duration-200 sm:col-span-7"
        style={{
          background: 'var(--doctor-hero-soft-bg)',
          borderColor: 'var(--doctor-hero-soft-border)',
          boxShadow: 'var(--doctor-hero-soft-shadow)',
          color: 'var(--doctor-hero-fg, #FFFFFF)',
        }}
      >
        <CardContent className="flex flex-1 flex-col justify-between p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-full border backdrop-blur-md',
                  isLemon
                    ? 'border-slate-900/15 bg-slate-900/10 text-slate-900'
                    : 'border-white/30 bg-white/18 text-white',
                )}
              >
                <DollarSign className="size-4" />
              </div>
              <span className="text-xs font-semibold tracking-wide opacity-95">
                Collections (LKR)
              </span>
            </div>
            <span
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums backdrop-blur-md',
                isLemon
                  ? 'border-slate-900/15 bg-slate-900/10 text-slate-900'
                  : 'border-white/25 bg-white/18 text-white',
              )}
            >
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
                stroke={trackStroke}
                strokeWidth="18"
                strokeLinecap="round"
              />
              {/* Invoiced Segment */}
              {invoicedLen > 0 ? (
                <path
                  d="M 28 104 A 82 82 0 0 1 192 104"
                  fill="none"
                  stroke={invoicedStroke}
                  strokeWidth="18"
                  strokeLinecap="round"
                  strokeDasharray={`${invoicedLen} ${arcLength}`}
                  strokeDashoffset="0"
                  className="transition-all duration-700"
                />
              ) : null}
              {/* Due Segment */}
              {dueLen > 0 ? (
                <path
                  d="M 28 104 A 82 82 0 0 1 192 104"
                  fill="none"
                  stroke={dueStroke}
                  strokeWidth="18"
                  strokeLinecap="round"
                  strokeDasharray={`${dueLen} ${arcLength}`}
                  strokeDashoffset={-(invoicedLen + gap)}
                  className="transition-all duration-700"
                />
              ) : null}
            </svg>

            <div className="-mt-11 flex flex-col items-center text-center">
              <span className="text-[10px] font-semibold tracking-wider uppercase opacity-80">
                Total
              </span>
              <span
                className="text-xl font-bold tracking-tight tabular-nums sm:text-2xl"
                title={`LKR ${combinedTotal.toFixed(2)}`}
              >
                LKR {formatCompactMoney(combinedTotal)}
              </span>
            </div>
          </div>

          {/* Clean Borderless Legends */}
          <div
            className={cn(
              'mt-1 flex items-center justify-around gap-3 border-t pt-2.5 text-xs',
              isLemon ? 'border-slate-900/15' : 'border-white/20',
            )}
          >
            <div className="flex items-center gap-1.5">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: invoicedStroke }}
              />
              <span className="opacity-85">Invoiced</span>
              <span
                className="font-bold tabular-nums"
                title={`LKR ${kpis.totalInvoiced}`}
              >
                {formatCompactMoney(kpis.totalInvoiced)}
              </span>
              <span className="text-[11px] tabular-nums opacity-80">({invoicedPct}%)</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: dueStroke }}
              />
              <span className="opacity-85">Due</span>
              <span
                className="font-bold tabular-nums"
                title={`LKR ${kpis.outstandingBalance}`}
              >
                {formatCompactMoney(kpis.outstandingBalance)}
              </span>
              <span className="text-[11px] tabular-nums opacity-80">({duePct}%)</span>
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
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--doctor-accent-text,#2563EB)]">
                  <CheckCircle2 className="size-2.5" />
                  {kpis.completedAppointments}
                </span>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--doctor-accent-2,#0EA5E9)]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--doctor-accent-2-text,#0284C7)]">
                  <Hourglass className="size-2.5" />
                  {kpis.waitingAppointments}
                </span>
              </div>
            </div>
            <div className={GLASS_ICON_CIRCLE}>
              <Users className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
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
              <Stethoscope className="size-4 text-[var(--doctor-accent-2-text,#0284C7)]" />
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
              <Building2 className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
