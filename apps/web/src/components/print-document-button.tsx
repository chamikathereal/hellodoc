import { useEffect, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ApiError, fetchProtectedDocumentHtml } from '@/lib/api';
import {
  type ExtraPrintPaymentInfo,
  formatPrintableBillingHtml,
} from '@/lib/format-printable-document';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';

type PrintDocumentDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  path: string | null;
  title?: string;
  description?: string;
  extraPaymentInfo?: ExtraPrintPaymentInfo;
};

export function PrintDocumentDialog({
  open,
  onOpenChange,
  path,
  title = 'Print preview',
  description = 'Review the document below, then print or save it as a PDF.',
  extraPaymentInfo,
}: PrintDocumentDialogProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    if (!open || !path) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setHtml(null);
    void fetchProtectedDocumentHtml(path)
      .then((documentHtml) => {
        if (!cancelled) setHtml(formatPrintableBillingHtml(documentHtml, path, extraPaymentInfo));
      })
      .catch((err) => {
        if (!cancelled) {
          const message =
            err instanceof ApiError
              ? err.message
              : err instanceof Error
                ? err.message
                : 'Unable to load document';
          setError(message);
          notify.error(message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, path, extraPaymentInfo]);

  const handlePrint = () => {
    const frame = frameRef.current;
    if (!frame?.contentWindow) return;
    frame.contentWindow.focus();
    frame.contentWindow.print();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-[min(960px,calc(100%-2rem))] max-w-none flex-col gap-4 rounded-3xl border-white/80 bg-white/90 backdrop-blur-xl sm:max-w-none dark:border-white/15 dark:bg-slate-900/90">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-white/75 bg-white/60 shadow-2xs dark:border-white/12 dark:bg-white/[0.04]">
          {loading ? <p className="p-6 text-sm text-muted-foreground">Loading printable document…</p> : null}
          {error ? <p className="p-6 text-sm text-destructive">{error}</p> : null}
          {html ? (
            <iframe
              ref={frameRef}
              title={title}
              srcDoc={html}
              className="h-[min(70vh,720px)] w-full bg-white"
            />
          ) : null}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <p className="text-xs text-muted-foreground">
            In the print dialog, choose Save as PDF to download a PDF copy.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-9 cursor-pointer rounded-full border-white/80 bg-white/75 px-4 text-xs font-semibold shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
            >
              Close
            </Button>
            <Button
              type="button"
              disabled={!html || loading}
              className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)] hover:text-white"
              onClick={handlePrint}
            >
              <Printer className="size-3.5" />
              Print / Save PDF
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type PrintDocumentButtonProps = {
  path: string;
  label?: string;
  title?: string;
  description?: string;
  variant?: React.ComponentProps<typeof Button>['variant'];
  size?: React.ComponentProps<typeof Button>['size'];
  className?: string;
  disabled?: boolean;
};

export function PrintDocumentButton({
  path,
  label = 'Print bill',
  title = 'Print preview',
  description = 'Review the document below, then print or save it as a PDF.',
  variant = 'outline',
  size = 'sm',
  className,
  disabled,
}: PrintDocumentButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        disabled={disabled}
        className={cn('gap-1.5', className)}
        onClick={() => setOpen(true)}
      >
        <Printer className="size-3.5" />
        {label}
      </Button>
      <PrintDocumentDialog
        open={open}
        onOpenChange={setOpen}
        path={path}
        title={title}
        description={description}
      />
    </>
  );
}
