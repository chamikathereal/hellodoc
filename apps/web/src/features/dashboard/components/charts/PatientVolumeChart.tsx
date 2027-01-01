import { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '../../glass';
import type { DashboardTrendPoint } from '../../types';
import { computeYAxisTicks, formatShortChartDate } from './chart-axis';

interface PatientVolumeChartProps {
  data: DashboardTrendPoint[];
}

export function PatientVolumeChart({ data }: PatientVolumeChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <Card className={`flex h-full flex-col ${LIQUID_GLASS_CARD}`}>
        <CardHeader>
          <CardTitle className="text-base font-semibold">Patient Visit Trends</CardTitle>
          <CardDescription>Daily consultation volume and completions</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          No appointment trend data for this selection.
        </CardContent>
      </Card>
    );
  }

  const rawMax = Math.max(...data.map((d) => Math.max(d.booked, d.completed, d.cancelled)), 1);
  const { yMax, ticks } = computeYAxisTicks(rawMax);
  const chartHeight = 160;

  return (
    <Card className={`flex h-full flex-col ${LIQUID_GLASS_CARD}`}>
      <CardHeader className="flex flex-col gap-2 pb-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className={GLASS_ICON_CIRCLE}>
            <BarChart3 className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
          </div>
          <div>
            <CardTitle className="text-base font-semibold">Patient Visit Trends</CardTitle>
            <CardDescription>Daily consultation volume and completions</CardDescription>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[var(--doctor-accent-hover,#1D4ED8)]" />
            <span className="text-muted-foreground">Booked</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[var(--doctor-accent-2,#0EA5E9)]" />
            <span className="text-muted-foreground">Completed</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[#94A3B8]" />
            <span className="text-muted-foreground">Cancelled</span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-end pt-2">
        <div className="relative flex flex-col">
          {/* Dark Floating Tooltip on Hover (multi-day timeline) */}
          {data.length > 1 && hoveredIdx !== null && data[hoveredIdx] ? (
            <div
              className="pointer-events-none absolute -top-9 z-10 -translate-x-1/2 rounded-xl bg-slate-900 px-3 py-1.5 text-xs text-white shadow-lg transition-all dark:bg-slate-800"
              style={{
                left: `calc(1.75rem + ${((hoveredIdx + 0.5) / data.length) * 100}% * 0.94)`,
              }}
            >
              <div className="font-semibold">{formatShortChartDate(data[hoveredIdx].date)}</div>
              <div className="text-[11px] text-slate-300 tabular-nums">
                Booked: <strong className="text-white">{data[hoveredIdx].booked}</strong> · Done:{' '}
                <strong className="text-[var(--doctor-accent-2,#38BDF8)]">{data[hoveredIdx].completed}</strong> · Cancelled:{' '}
                <strong className="text-slate-400">{data[hoveredIdx].cancelled}</strong>
              </div>
            </div>
          ) : null}

          <div className="flex items-stretch gap-2">
            {/* Dynamic Left Y-Axis */}
            <div className="flex h-44 w-7 shrink-0 flex-col-reverse justify-between text-right text-[10px] font-medium text-muted-foreground/80 tabular-nums">
              {ticks.map((tick) => (
                <span key={tick} className="leading-none">
                  {tick}
                </span>
              ))}
            </div>

            {/* Chart Plot Area */}
            {data.length === 1 ? (
              <div className="relative grid h-44 min-w-0 flex-1 grid-cols-3 gap-4 border-b border-border/70">
                {/* Faint gridlines */}
                <div className="pointer-events-none absolute inset-0 flex flex-col-reverse justify-between">
                  {ticks.map((tick) => (
                    <div
                      key={tick}
                      className={
                        tick === 0
                          ? 'w-full border-b border-transparent'
                          : 'w-full border-t border-dashed border-foreground/[0.07]'
                      }
                    />
                  ))}
                </div>

                {[
                  { label: 'Booked', count: data[0].booked, color: 'bg-[var(--doctor-accent-hover,#1D4ED8)]', text: 'text-[var(--doctor-accent-text,#2563EB)]' },
                  { label: 'Completed', count: data[0].completed, color: 'bg-[var(--doctor-accent-2,#0EA5E9)]', text: 'text-[var(--doctor-accent-2,#0284C7)]' },
                  { label: 'Cancelled', count: data[0].cancelled, color: 'bg-[#94A3B8]', text: 'text-muted-foreground' },
                ].map((bar) => {
                  const pct = Math.min(100, (bar.count / yMax) * 100);
                  return (
                    <div
                      key={bar.label}
                      className="relative z-10 flex h-full flex-col items-center justify-end"
                      title={`${formatShortChartDate(data[0].date)} · ${bar.label}: ${bar.count}`}
                    >
                      <div
                        className="relative flex w-14 items-end justify-center sm:w-20"
                        style={{ height: `${Math.max(pct, 2)}%` }}
                      >
                        <span
                          className={`absolute bottom-full left-1/2 -translate-x-1/2 pb-1 text-xs font-bold leading-none tabular-nums ${bar.text}`}
                        >
                          {bar.count}
                        </span>
                        <div className={`h-full w-full rounded-t-2xl transition-all duration-300 ${bar.color}`} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="h-44 min-w-0 flex-1">
                <svg className="size-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 500 160">
                  {/* Faint Horizontal Gridlines aligned to Y-Axis ticks */}
                  {ticks.map((tick) => {
                    const y = chartHeight - (tick / yMax) * chartHeight;
                    return (
                      <line
                        key={tick}
                        x1="0"
                        y1={y}
                        x2="500"
                        y2={y}
                        stroke="currentColor"
                        strokeOpacity={tick === 0 ? 0.14 : 0.07}
                        strokeDasharray={tick === 0 ? undefined : '4 4'}
                      />
                    );
                  })}

                  {/* Data Bars */}
                  {data.map((item, i) => {
                    const barGroupWidth = 500 / data.length;
                    const barWidth = Math.min(Math.max(barGroupWidth * 0.22, 6), 22);
                    const centerX = i * barGroupWidth + barGroupWidth / 2;

                    const bookedH = (item.booked / yMax) * chartHeight;
                    const completedH = (item.completed / yMax) * chartHeight;
                    const cancelledH = (item.cancelled / yMax) * chartHeight;

                    const bookedY = chartHeight - bookedH;
                    const completedY = chartHeight - completedH;
                    const cancelledY = chartHeight - cancelledH;

                    return (
                      <g
                        key={item.date}
                        className="cursor-pointer transition-opacity hover:opacity-85"
                        onMouseEnter={() => setHoveredIdx(i)}
                        onMouseLeave={() => setHoveredIdx(null)}
                      >
                        <rect
                          x={i * barGroupWidth}
                          y="0"
                          width={barGroupWidth}
                          height={chartHeight}
                          fill="currentColor"
                          fillOpacity={hoveredIdx === i ? 0.04 : 0}
                        />

                        <rect
                          x={centerX - barWidth * 1.5 - 3}
                          y={bookedH > 0 ? bookedY : chartHeight - 2}
                          width={barWidth}
                          height={Math.max(bookedH, 2)}
                          rx="6"
                          className="fill-[var(--doctor-accent-hover,#1D4ED8)] transition-all duration-300"
                        />

                        <rect
                          x={centerX - barWidth * 0.5}
                          y={completedH > 0 ? completedY : chartHeight - 2}
                          width={barWidth}
                          height={Math.max(completedH, 2)}
                          rx="6"
                          className="fill-[var(--doctor-accent-2,#0EA5E9)] transition-all duration-300"
                        />

                        <rect
                          x={centerX + barWidth * 0.5 + 3}
                          y={cancelledH > 0 ? cancelledY : chartHeight - 2}
                          width={barWidth}
                          height={Math.max(cancelledH, 2)}
                          rx="6"
                          className="fill-[#94A3B8] transition-all duration-300"
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>

          {/* X Axis labels */}
          {data.length === 1 ? (
            <div className="mt-2 grid grid-cols-3 gap-4 pl-9 text-center text-[11px] font-medium text-muted-foreground">
              <span>Booked</span>
              <span>Completed</span>
              <span>Cancelled</span>
            </div>
          ) : (
            <div className="mt-2 flex justify-between pl-9 text-[11px] text-muted-foreground">
              {data.length <= 7
                ? data.map((d) => <span key={d.date}>{formatShortChartDate(d.date)}</span>)
                : [data[0], data[Math.floor(data.length / 2)], data[data.length - 1]].map((d, i) => (
                    <span key={i}>{d ? formatShortChartDate(d.date) : ''}</span>
                  ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
