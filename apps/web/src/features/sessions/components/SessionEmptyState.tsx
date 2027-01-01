import { CalendarPlus } from 'lucide-react';
import { ResetButton } from '@/components/action-buttons';
import { Button } from '@/components/ui/button';
import { GLASS_ICON_CIRCLE } from '@/features/dashboard/glass';
import { cn } from '@/lib/utils';

export function SessionEmptyState({
  variant,
  onReset,
  onCreate,
}: {
  variant: 'empty' | 'filtered';
  onReset?: () => void;
  onCreate?: () => void;
}) {
  if (variant === 'filtered') {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
        <p className="text-sm font-medium text-foreground">No sessions match your filters.</p>
        <p className="text-sm text-muted-foreground">
          Try adjusting search, doctor, dates or status.
        </p>
        {onReset ? <ResetButton onClick={onReset} className="rounded-full" /> : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
      <div className={cn(GLASS_ICON_CIRCLE, 'size-12 text-[var(--doctor-accent-text,#2563EB)]')}>
        <CalendarPlus className="size-5" />
      </div>
      <div>
        <p className="text-sm font-medium text-foreground">No consultation sessions yet</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Create your first session to start organizing doctor availability.
        </p>
      </div>
      <Button
        type="button"
        onClick={onCreate}
        className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
      >
        <CalendarPlus className="size-4" />
        Create Session
      </Button>
    </div>
  );
}
