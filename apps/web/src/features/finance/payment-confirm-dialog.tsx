import { Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatLkr } from './finance-api';

export type PaymentConfirmRow = {
  label: string;
  value: string;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  amount: number | string;
  rows?: PaymentConfirmRow[];
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  onConfirm: () => Promise<void> | void;
};

export function PaymentConfirmDialog({
  open,
  onOpenChange,
  title = 'Confirm Payment',
  description = 'Please verify the payment details below before proceeding.',
  amount,
  rows = [],
  confirmLabel = 'Confirm & Pay',
  cancelLabel = 'Cancel',
  loading = false,
  onConfirm,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={(next) => !loading && onOpenChange(next)}>
      <DialogContent className="rounded-2xl border-white/80 bg-white/95 shadow-2xl backdrop-blur-2xl sm:max-w-md dark:border-white/15 dark:bg-slate-900/95">
        <DialogHeader className="text-left">
          <div className="mb-1 flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#2563EB]/10 text-[#2563EB] dark:bg-sky-400/15 dark:text-sky-400">
              <ShieldCheck className="size-5" />
            </div>
            <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            {description}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="rounded-xl border border-[#2563EB]/15 bg-[#2563EB]/[0.04] px-4 py-3 text-center dark:border-sky-400/20 dark:bg-sky-400/[0.06]">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Total Amount
            </p>
            <p className="mt-0.5 text-2xl font-bold tabular-nums text-foreground">
              {formatLkr(amount)}
            </p>
          </div>

          {rows.length > 0 ? (
            <div className="divide-y divide-border/60 rounded-xl border bg-muted/20 text-xs">
              {rows.map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <span className="text-muted-foreground">{row.label}</span>
                  <span className="text-right font-medium text-foreground">{row.value}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => onOpenChange(false)}
            className="h-9 cursor-pointer rounded-full px-5 text-xs font-semibold"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            disabled={loading}
            onClick={() => void onConfirm()}
            className="h-9 cursor-pointer rounded-full bg-[#2563EB] px-5 text-xs font-semibold text-white shadow-sm hover:bg-[#1D4ED8]"
          >
            {loading ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null}
            {loading ? 'Processing…' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
