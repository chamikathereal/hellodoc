import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api';
import type { ScheduleTemplate } from '@/lib/clinic-types';

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** Mirrors the API rule: every booked patient must fit within the session time. */
function validate(template: ScheduleTemplate, capacity: number, duration: number): string | null {
  if (!Number.isInteger(capacity) || capacity < 1) return 'Capacity must be a whole number of at least 1';
  if (capacity > 500) return 'Capacity cannot be more than 500';
  if (!Number.isInteger(duration) || duration < 1) {
    return 'Duration must be a whole number of at least 1 minute';
  }
  if (duration > 240) return 'Duration cannot be more than 240 minutes';
  const sessionMinutes = toMinutes(template.localEndTime) - toMinutes(template.localStartTime);
  if (duration > sessionMinutes) {
    return `Duration (${duration} min) cannot be longer than the session (${sessionMinutes} min)`;
  }
  if (capacity * duration > sessionMinutes) {
    const maxCapacity = Math.floor(sessionMinutes / duration);
    return (
      `${capacity} patients × ${duration} min = ${capacity * duration} min, but the session is only ` +
      `${sessionMinutes} min. Reduce capacity to ${maxCapacity} or less, or shorten the duration.`
    );
  }
  return null;
}

/**
 * Updates capacity and duration for a weekly schedule template and all of its upcoming
 * scheduled sessions in one action.
 */
export function ScheduleTemplateBulkUpdateDialog({
  template,
  templateLabel,
  onOpenChange,
  onConfirm,
}: {
  template: ScheduleTemplate | null;
  templateLabel: string;
  onOpenChange: (open: boolean) => void;
  onConfirm: (capacity: number, expectedDurationMinutes: number) => Promise<void>;
}) {
  const [capacity, setCapacity] = useState(20);
  const [duration, setDuration] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!template) return;
    setCapacity(template.defaultCapacity);
    setDuration(template.expectedDurationMinutes);
    setError(null);
  }, [template]);

  return (
    <Dialog
      open={template !== null}
      onOpenChange={(next) => {
        if (busy) return;
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Bulk update sessions</DialogTitle>
          <DialogDescription>
            Update capacity and per-patient duration for {templateLabel} and its upcoming sessions.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="bulk-capacity">Capacity</Label>
            <Input
              id="bulk-capacity"
              type="number"
              min={1}
              max={500}
              step={1}
              className="h-9 rounded-full border-white/80 bg-white/70 px-3.5 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
              value={Number.isNaN(capacity) ? '' : capacity}
              onChange={(e) => {
                setCapacity(e.target.value === '' ? Number.NaN : Number(e.target.value));
                setError(null);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bulk-duration">Per-patient (min)</Label>
            <Input
              id="bulk-duration"
              type="number"
              min={1}
              max={240}
              step={1}
              className="h-9 rounded-full border-white/80 bg-white/70 px-3.5 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
              value={Number.isNaN(duration) ? '' : duration}
              onChange={(e) => {
                setDuration(e.target.value === '' ? Number.NaN : Number(e.target.value));
                setError(null);
              }}
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Sessions with more bookings or changed times are skipped.
        </p>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm transition-colors hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
            disabled={busy}
            onClick={async () => {
              if (!template) return;
              const validationError = validate(template, capacity, duration);
              setError(validationError);
              if (validationError) return;
              setBusy(true);
              try {
                await onConfirm(capacity, duration);
                onOpenChange(false);
              } catch (err) {
                setError(err instanceof ApiError || err instanceof Error ? err.message : 'Bulk update failed');
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Updating…' : 'Update sessions'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
