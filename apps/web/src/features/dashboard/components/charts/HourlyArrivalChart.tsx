import { Clock } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '../../glass';
import type { HourlyArrivalItem } from '../../types';
import { computeYAxisTicks } from './chart-axis';

interface HourlyArrivalChartProps {
  data: HourlyArrivalItem[];
}

export function HourlyArrivalChart({ data }: HourlyArrivalChartProps) {
  const rawMax = Math.max(...data.map((d) => d.count), 1);
  const { yMax, ticks } = computeYAxisTicks(rawMax);
  const peakCount = Math.max(...data.map((d) => d.count), 0);

  return (
    <Card className={`flex flex-col ${LIQUID_GLASS_CARD}`}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className={GLASS_ICON_CIRCLE}>
              <Clock className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold">Peak Patient Arrival Hours</CardTitle>
              <CardDescription>Hourly check-in distribution (08:00 AM - 09:00 PM)</CardDescription>
            </div>
          </div>
          {peakCount === 0 ? (
            <span className="rounded-full bg-foreground/[0.05] px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
              No check-ins yet
            </span>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="pt-1">
        <div className="flex flex-col">
          <div className="flex items-stretch gap-2">
            {/* Dynamic Left Y-Axis */}
            <div className="flex h-36 w-7 shrink-0 flex-col-reverse justify-between text-right text-[10px] font-medium text-muted-foreground/80 tabular-nums">
              {ticks.map((tick) => (
                <span key={tick} className="leading-none">
                  {tick}
                </span>
              ))}
            </div>

            {/* Plot Area with Faint Horizontal Gridlines */}
            <div className="relative flex h-36 min-w-0 flex-1 items-end justify-between gap-1 border-b border-border/70 sm:gap-1.5">
              {/* Faint gridlines */}
              <div className="pointer-events-none absolute inset-0 flex flex-col-reverse justify-between">
                {ticks.map((tick) => (
                  <div
                    key={tick}
                    className={cn(
                      'w-full',
                      tick === 0 ? 'border-b border-transparent' : 'border-t border-dashed border-foreground/[0.07]',
                    )}
                  />
                ))}
              </div>

              {data.map((item) => {
                const heightPct = Math.min(100, (item.count / yMax) * 100);
                const isPeak = item.count === peakCount && item.count > 0;

                return (
                  <div
                    key={item.hour}
                    className="relative z-10 flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                    title={`${item.label}: ${item.count} patient${item.count === 1 ? '' : 's'}`}
                  >
                    <div className="relative w-full" style={{ height: `${heightPct}%` }}>
                      {item.count > 0 ? (
                        <span
                          className={cn(
                            'absolute bottom-full left-1/2 -translate-x-1/2 pb-0.5 text-[10px] font-semibold leading-none tabular-nums',
                            isPeak ? 'text-[var(--doctor-accent-text,#2563EB)]' : 'text-foreground',
                          )}
                        >
                          {item.count}
                        </span>
                      ) : null}
                      <div
                        className={cn(
                          'h-full w-full rounded-t-full transition-all duration-300',
                          isPeak
                            ? 'bg-[var(--doctor-accent-hover,#1D4ED8)]'
                            : 'bg-[var(--doctor-accent-2,#0EA5E9)]/70 hover:bg-[var(--doctor-accent-2,#0EA5E9)]',
                        )}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Compact Single-line Hour Labels */}
          <div className="mt-2 flex items-center justify-between gap-1 pl-9 sm:gap-1.5">
            {data.map((item) => {
              const [hour, period] = item.label.split(' ');
              const compactHour = `${Number(hour)}${period?.[0]?.toLowerCase() ?? ''}`;
              return (
                <span
                  key={item.hour}
                  className="min-w-0 flex-1 text-center text-[10px] leading-none text-muted-foreground tabular-nums"
                >
                  {compactHour}
                </span>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
