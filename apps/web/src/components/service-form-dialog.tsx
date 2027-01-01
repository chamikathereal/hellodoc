import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Layers, Tag, Trash2 } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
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
import { Switch } from '@/components/ui/switch';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_SUBCARD } from '@/features/dashboard/glass';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';

export type ServiceRecord = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  price: string;
  currency: string;
  tax_classification: 'UNCLASSIFIED' | 'TAXABLE' | 'EXEMPT';
  active: boolean;
  created_at?: string;
  updated_at?: string;
};

const COMMON_PRESETS = [
  { code: 'DOC_CONSULT', name: 'Doctor Consultation Fee', price: '1500.00', desc: 'Standard outpatient physician consultation' },
  { code: 'CLINIC_FEE', name: 'Clinic / Facility Fee', price: '500.00', desc: 'Dispensary & registration facility charge' },
  { code: 'MEDICINES', name: 'Medicines / Pharmacy', price: '0.00', desc: 'Prescription pharmaceuticals and supplies' },
  { code: 'DRESSING', name: 'Wound Dressing & Care', price: '850.00', desc: 'Sterile wound cleansing and dressing application' },
  { code: 'NEBULIZATION', name: 'Nebulization Therapy', price: '750.00', desc: 'Inhalation therapy and bronchodilator delivery' },
  { code: 'BLOOD_GLUCOSE', name: 'Random Blood Glucose Test', price: '350.00', desc: 'Point-of-care capillary blood sugar test' },
  { code: 'ECG_RECORDING', name: '12-Lead ECG Recording', price: '1200.00', desc: 'Diagnostic resting electrocardiogram' },
];

type ServiceFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  service?: ServiceRecord | null;
  existingCodes?: string[];
  onSuccess: (savedServiceId: string) => void;
};

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateUniqueServiceCode(existingCodes: string[] = []): string {
  const used = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
  for (let attempt = 0; attempt < 50; attempt += 1) {
    let suffix = '';
    for (let i = 0; i < 6; i += 1) {
      suffix += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    const candidate = `SVC_${suffix}`;
    if (!used.has(candidate)) {
      return candidate;
    }
  }
  return `SVC_${Date.now().toString(36).toUpperCase().slice(-8)}`;
}

export function ServiceFormDialog({
  open,
  onOpenChange,
  service,
  existingCodes = [],
  onSuccess,
}: ServiceFormDialogProps) {
  const isEdit = Boolean(service);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('0.00');
  const [active, setActive] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const existingCodesRef = useRef(existingCodes);
  existingCodesRef.current = existingCodes;

  useEffect(() => {
    if (open) {
      if (service) {
        setCode(service.code);
        setName(service.name);
        setDescription(service.description ?? '');
        setPrice(service.price);
        setActive(service.active);
      } else {
        setCode(generateUniqueServiceCode(existingCodesRef.current));
        setName('');
        setDescription('');
        setPrice('0.00');
        setActive(true);
      }
      setError(null);
    }
  }, [open, service]);

  function applyPreset(preset: typeof COMMON_PRESETS[number]) {
    const used = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
    setCode(used.has(preset.code) ? generateUniqueServiceCode(existingCodes) : preset.code);
    setName(preset.name);
    setPrice(preset.price);
    setDescription(preset.desc);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedCode = code.trim().toUpperCase();
    const trimmedName = name.trim();
    const trimmedDesc = description.trim();
    const trimmedPrice = price.trim();

    if (!isEdit && !/^[A-Z0-9_-]{2,20}$/.test(trimmedCode)) {
      const message =
        'Service code must be 2-20 characters uppercase alphanumeric, dash or underscore (e.g. DOC_CONSULT).';
      setError(message);
      notify.validation(message);
      return;
    }

    if (trimmedName.length < 2) {
      const message = 'Service name must be at least 2 characters long.';
      setError(message);
      notify.validation(message);
      return;
    }

    if (!/^\d+(\.\d{1,2})?$/.test(trimmedPrice)) {
      const message = 'Price must be a valid non-negative amount with up to 2 decimal places (e.g. 1500.00).';
      setError(message);
      notify.validation(message);
      return;
    }

    setSubmitting(true);
    try {
      if (isEdit && service) {
        await api(`/clinic/billing/services/${service.id}`, {
          method: 'PATCH',
          json: {
            name: trimmedName,
            description: trimmedDesc || null,
            price: Number(trimmedPrice).toFixed(2),
            active,
          },
        });
        onSuccess(service.id);
      } else {
        const res = await api<{ id: string }>('/clinic/billing/services', {
          method: 'POST',
          json: {
            code: trimmedCode,
            name: trimmedName,
            description: trimmedDesc || null,
            price: Number(trimmedPrice).toFixed(2),
            // Tax classification is hidden for now; new services keep the previous form default.
            taxClassification: 'EXEMPT',
          },
        });
        onSuccess(res.id);
      }
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save service');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-hidden rounded-3xl border-white/80 bg-white/90 p-0 shadow-2xl backdrop-blur-2xl dark:border-white/15 dark:bg-slate-900/90">
        <form onSubmit={handleSubmit} className="flex max-h-[90vh] flex-col">
          <DialogHeader className="border-b border-white/60 px-6 pt-6 pb-4 dark:border-white/10">
            <div className="flex items-center gap-3">
              <div className={GLASS_ICON_CIRCLE}>
                <Tag className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
              </div>
              <div>
                <DialogTitle className="text-base font-semibold">
                  {isEdit ? 'Edit Service' : 'Add New Billing Service'}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs">
                  {isEdit
                    ? `Updating pricing and billing properties for code: ${service?.code}`
                    : 'Register a clinical consultation, pharmacy category, procedure, or diagnostic service.'}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {error && (
              <Alert variant="destructive" className="rounded-2xl">
                <AlertCircle className="size-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {!isEdit && (
              <div className={cn(LIQUID_GLASS_SUBCARD, 'space-y-2.5 p-3.5 hover:bg-white/45 dark:hover:bg-white/[0.04]')}>
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Layers className="size-3.5 text-[var(--doctor-accent-text,#2563EB)]" />
                  Quick presets
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {COMMON_PRESETS.map((preset) => (
                    <button
                      key={preset.code}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className="inline-flex cursor-pointer items-center rounded-full border border-white/80 bg-white/80 px-3 py-1 text-xs font-medium text-foreground shadow-2xs transition-colors hover:border-[var(--doctor-accent,#2563EB)]/30 hover:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] hover:text-[var(--doctor-accent-text,#2563EB)] dark:border-white/15 dark:bg-white/[0.07]"
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="service-code" className="text-xs font-semibold">
                  Service Code <span className="text-destructive">*</span>
                </Label>
                {isEdit ? (
                  <div className="pt-1">
                    <Badge tone="suspended" className="rounded-full px-3 py-1 font-mono text-xs">
                      {code}
                    </Badge>
                  </div>
                ) : (
                  <Input
                    id="service-code"
                    placeholder="e.g. DOC_CONSULT"
                    value={code}
                    readOnly
                    disabled
                    className="h-9 cursor-not-allowed rounded-full border-white/80 bg-white/55 font-mono uppercase dark:border-white/15 dark:bg-white/[0.04]"
                    required
                  />
                )}
                {!isEdit && (
                  <p className="text-[11px] text-muted-foreground">Unique identifier used in billing.</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="service-price" className="text-xs font-semibold">
                  Default Price (LKR) <span className="text-destructive">*</span>
                </Label>
                <div className="relative">
                  <span className="absolute top-1/2 left-3.5 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                    LKR
                  </span>
                  <Input
                    id="service-price"
                    type="text"
                    inputMode="decimal"
                    placeholder="1500.00"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="h-9 rounded-full border-white/80 bg-white/75 pl-12 font-medium tabular-nums shadow-2xs dark:border-white/15 dark:bg-slate-950/55"
                    required
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">Can be adjusted per invoice at cashier checkout.</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="service-name" className="text-xs font-semibold">
                Service Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="service-name"
                placeholder="e.g. Doctor Consultation Fee"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-9 rounded-full border-white/80 bg-white/75 shadow-2xs dark:border-white/15 dark:bg-slate-950/55"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="service-desc" className="text-xs font-semibold">
                Description (Optional)
              </Label>
              <Input
                id="service-desc"
                placeholder="Clinical details, notes, or patient instructions"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="h-9 rounded-full border-white/80 bg-white/75 shadow-2xs dark:border-white/15 dark:bg-slate-950/55"
              />
            </div>

            {isEdit && (
              <div className="flex flex-col justify-center space-y-1.5 pt-1">
                <Label htmlFor="service-active" className="cursor-pointer text-xs font-semibold">
                  Active Status
                </Label>
                <div className="flex items-center gap-3 pt-1">
                  <Switch
                    id="service-active"
                    checked={active}
                    onCheckedChange={setActive}
                  />
                  <span className="text-xs text-muted-foreground">
                    {active ? 'Available for cashier billing' : 'Deactivated / Hidden from invoices'}
                  </span>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 border-t border-white/60 bg-white/40 px-6 py-4 dark:border-white/10 dark:bg-white/[0.02]">
            <Button
              type="button"
              variant="outline"
              className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 dark:border-white/15 dark:bg-white/[0.06]"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-5 font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
            >
              {submitting ? 'Saving…' : isEdit ? 'Save Changes' : 'Register Service'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type DeleteServiceDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  service: ServiceRecord | null;
  onSuccess: (resultMessage: string) => void;
};

export function DeleteServiceDialog({
  open,
  onOpenChange,
  service,
  onSuccess,
}: DeleteServiceDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!service) return null;

  async function handleDelete() {
    if (!service) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await api<{ deleted: boolean; deactivated?: boolean; message: string }>(
        `/clinic/billing/services/${service.id}`,
        { method: 'DELETE' },
      );
      onSuccess(res.message);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete service');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-3xl border-white/80 bg-white/90 shadow-2xl backdrop-blur-2xl dark:border-white/15 dark:bg-slate-900/90">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className={cn(GLASS_ICON_CIRCLE, 'text-destructive')}>
              <Trash2 className="size-4" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold text-destructive">
                Delete Billing Service
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs">
                Remove <strong>{service.name}</strong> ({service.code})?
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {error && (
          <Alert variant="destructive" className="rounded-2xl">
            <AlertCircle className="size-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <p className="rounded-2xl border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/25 dark:text-amber-200">
          Services used in past invoices will be archived instead of deleted.
        </p>

        <DialogFooter className="gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 dark:border-white/15 dark:bg-white/[0.06]"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="h-9 cursor-pointer rounded-full px-5 font-semibold"
            onClick={handleDelete}
            disabled={submitting}
          >
            {submitting ? 'Removing…' : 'Delete'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
