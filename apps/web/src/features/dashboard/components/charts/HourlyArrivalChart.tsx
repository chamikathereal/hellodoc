import { Clock } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { LIQUID_GLASS_CARD } from '../../glass';
import type { HourlyArrivalItem } from '../../types';

interface HourlyArrivalChartProps {
  data: HourlyArrivalItem[];
}

export function HourlyArrivalChart({ data }: HourlyArrivalChartProps) {
  const maxCount = Math.max(...data.map((d) => d.count), 1);

  return (
    <Card className={`flex h-full flex-col ${LIQUID_GLASS_CARD}`}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold">Peak Patient Arrival Hours</CardTitle>
            <CardDescription>Hourly check-in rush distribution (08:00 AM - 09:00 PM)</CardDescription>
          </div>
          <div className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Clock className="size-3.5" />
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-end pt-2">
        <div className="flex h-48 items-stretch justify-between gap-1 sm:gap-1.5">
          {data.map((item) => {
            const heightPct = (item.count / maxCount) * 100;
            const isPeak = item.count === maxCount && item.count > 0;
            const [hour, period] = item.label.split(' ');

            return (
              <div
                key={item.hour}
                className="flex min-w-0 flex-1 flex-col"
                title={`${item.label}: ${item.count} patient${item.count === 1 ? '' : 's'}`}
              >
                {/* Count label sits on top of the bar */}
                <div className="flex min-h-0 flex-1 flex-col items-center justify-end border-b border-border pt-5">
                  <div className="relative w-full" style={{ height: `${heightPct}%` }}>
                    <span
                      className={cn(
                        'absolute bottom-full left-1/2 -translate-x-1/2 pb-0.5 text-[11px] leading-none tabular-nums',
                        item.count > 0 ? 'font-semibold text-foreground' : 'text-muted-foreground/60',
                      )}
                    >
                      {item.count}
                    </span>
                    <div
                      className={cn(
                        'h-full w-full rounded-t-sm',
                        isPeak ? 'bg-primary' : 'bg-primary/50',
                      )}
                    />
                  </div>
                </div>

                {/* Hour label */}
                <span className="mt-1.5 text-center text-[10px] leading-tight text-muted-foreground">
                  {hour}
                  <span className="block">{period}</span>
                </span>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
