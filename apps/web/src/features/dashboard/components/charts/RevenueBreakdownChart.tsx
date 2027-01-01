import { Banknote, CreditCard, Landmark, Wallet } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn, formatCompactMoney } from '@/lib/utils';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD, LIQUID_GLASS_SUBCARD } from '../../glass';

interface RevenueBreakdownChartProps {
  cash: string;
  card: string;
  bank: string;
  total: string;
}

export function RevenueBreakdownChart({ cash, card, bank, total }: RevenueBreakdownChartProps) {
  const cashNum = Math.max(0, parseFloat(cash) || 0);
  const cardNum = Math.max(0, parseFloat(card) || 0);
  const bankNum = Math.max(0, parseFloat(bank) || 0);
  const sum = cashNum + cardNum + bankNum;
  const totalNum = sum > 0 ? sum : 0.001;

  const cashPct = sum > 0 ? Math.round((cashNum / totalNum) * 100) : 0;
  const cardPct = sum > 0 ? Math.round((cardNum / totalNum) * 100) : 0;
  const bankPct = sum > 0 ? Math.max(0, 100 - cashPct - cardPct) : 0;

  const rings = [
    {
      label: 'Cash',
      amount: cash,
      value: cashNum,
      pct: cashPct,
      radius: 68,
      stroke: 'var(--doctor-accent-hover, #1D4ED8)',
      iconBg: 'bg-[var(--doctor-accent-hover,#1D4ED8)]/12',
      pillClass: 'bg-[var(--doctor-accent-hover,#1D4ED8)]/12 text-[var(--doctor-accent-text,#2563EB)]',
      Icon: Banknote,
    },
    {
      label: 'Card (POS)',
      amount: card,
      value: cardNum,
      pct: cardPct,
      radius: 53,
      stroke: 'var(--doctor-accent-2, #0EA5E9)',
      iconBg: 'bg-[var(--doctor-accent-2,#0EA5E9)]/14',
      pillClass: 'bg-[var(--doctor-accent-2,#0EA5E9)]/14 text-[var(--doctor-accent-2-text,#0284C7)]',
      Icon: CreditCard,
    },
    {
      label: 'Bank Transfer',
      amount: bank,
      value: bankNum,
      pct: bankPct,
      radius: 38,
      stroke: 'var(--doctor-accent-3, #60A5FA)',
      iconBg: 'bg-[var(--doctor-accent-3,#60A5FA)]/18',
      pillClass: 'bg-[var(--doctor-accent-3,#60A5FA)]/18 text-[var(--doctor-accent-text,#2563EB)]',
      Icon: Landmark,
    },
  ];

  return (
    <Card className={`flex h-full flex-col ${LIQUID_GLASS_CARD}`}>
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2.5">
          <div className={GLASS_ICON_CIRCLE}>
            <Wallet className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
          </div>
          <div>
            <CardTitle className="text-base font-semibold">Payment Channels</CardTitle>
            <CardDescription>Collection breakdown by settlement method</CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-1">
        {/* Concentric Activity Rings + Top-Right Total Callout */}
        <div className="relative mx-auto flex w-full max-w-[260px] items-center justify-center py-1">
          <svg className="size-44 overflow-visible" viewBox="0 0 160 160" aria-hidden="true">
            {/* Mirror + rotate so 270° tracks start at 12 o'clock and sweep counter-clockwise, leaving top-right open */}
            <g transform="translate(160, 0) scale(-1, 1) rotate(-90 80 80)">
              {rings.map((ring) => {
                const circumference = 2 * Math.PI * ring.radius;
                const trackLen = circumference * 0.75;
                const fillLen = sum > 0 ? (ring.pct / 100) * trackLen : 0;

                return (
                  <g key={ring.label}>
                    <circle
                      cx="80"
                      cy="80"
                      r={ring.radius}
                      fill="none"
                      className="stroke-foreground/[0.08]"
                      strokeWidth="9.5"
                      strokeLinecap="round"
                      strokeDasharray={`${trackLen} ${circumference}`}
                    />
                    {fillLen > 0 ? (
                      <circle
                        cx="80"
                        cy="80"
                        r={ring.radius}
                        fill="none"
                        stroke={ring.stroke}
                        strokeWidth="9.5"
                        strokeLinecap="round"
                        strokeDasharray={`${fillLen} ${circumference}`}
                        className="transition-all duration-700"
                      />
                    ) : null}
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Total Callout tucked cleanly in the open top-right pocket */}
          <div className="absolute top-3 right-1 flex flex-col items-start text-left sm:right-0">
            <span
              className="text-lg font-bold tracking-tight text-foreground tabular-nums sm:text-xl"
              title={`LKR ${total}`}
            >
              {formatCompactMoney(total)}
            </span>
            <span className="text-[11px] font-medium text-muted-foreground">LKR Collected</span>
          </div>
        </div>

        {/* Distinct Frosted Channel Sub-Cards with Ring-Colored Icons */}
        <div className="space-y-2">
          {rings.map(({ label, amount, pct, stroke, iconBg, pillClass, Icon }) => (
            <div
              key={label}
              className={cn(LIQUID_GLASS_SUBCARD, 'flex items-center justify-between gap-2 px-3 py-2 text-xs')}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className={cn('flex size-7 shrink-0 items-center justify-center rounded-xl', iconBg)}>
                  <Icon className="size-3.5" style={{ color: stroke }} />
                </div>
                <span className="truncate font-semibold text-foreground">{label}</span>
              </div>

              <div className="flex shrink-0 items-center gap-2 tabular-nums">
                <span className="font-semibold text-foreground" title={`LKR ${amount}`}>
                  LKR {formatCompactMoney(amount)}
                </span>
                <span
                  className={cn(
                    'inline-flex min-w-[2.5rem] items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-semibold',
                    pillClass,
                  )}
                >
                  {pct}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
