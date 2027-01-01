import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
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
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';
import type { Supplier } from '../types';

const supplierSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Supplier name is required')
    .regex(/^[A-Za-z\s]+$/, 'Only letters and spaces are allowed (no numbers or special characters)')
    .max(200),
  mobileNumber: z
    .string()
    .trim()
    .min(1, 'Mobile number is required')
    .regex(/^\d{10}$/, 'Mobile number must be exactly 10 digits'),
  email: z
    .string()
    .trim()
    .max(200)
    .refine((val) => val === '' || z.string().email().safeParse(val).success, {
      message: 'Enter a valid email address (e.g. name@example.com)',
    }),
  physicalAddress: z.string().trim().max(500),
});

type SupplierFormValues = z.infer<typeof supplierSchema>;

type AddSupplierDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supplier?: Supplier | null;
  onSuccess: (supplier: Supplier) => void;
};

export function AddSupplierDialog({
  open,
  onOpenChange,
  supplier,
  onSuccess,
}: AddSupplierDialogProps) {
  const isEdit = Boolean(supplier);
  const [nameHintError, setNameHintError] = useState<string | null>(null);
  const [mobileHintError, setMobileHintError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<SupplierFormValues>({
    resolver: zodResolver(supplierSchema),
    mode: 'onChange',
    defaultValues: {
      name: '',
      mobileNumber: '',
      email: '',
      physicalAddress: '',
    },
  });

  useEffect(() => {
    if (open) {
      if (supplier) {
        reset({
          name: supplier.name,
          mobileNumber: supplier.mobileNumber,
          email: supplier.email ?? '',
          physicalAddress: supplier.physicalAddress ?? '',
        });
      } else {
        reset({ name: '', mobileNumber: '', email: '', physicalAddress: '' });
      }
      setNameHintError(null);
      setMobileHintError(null);
    }
  }, [open, supplier, reset]);

  const onSubmit = async (values: SupplierFormValues) => {
    try {
      const saved =
        isEdit && supplier
          ? await api<Supplier>(`/clinic/inventory/suppliers/${supplier.id}`, {
              method: 'PATCH',
              toast: false,
              json: {
                name: values.name,
                mobileNumber: values.mobileNumber,
                email: values.email,
                physicalAddress: values.physicalAddress,
              },
            })
          : await api<Supplier>('/clinic/inventory/suppliers', {
              method: 'POST',
              toast: false,
              json: {
                name: values.name,
                mobileNumber: values.mobileNumber,
                email: values.email || undefined,
                physicalAddress: values.physicalAddress || undefined,
              },
            });
      notify.success(
        isEdit ? 'Supplier updated successfully' : 'Supplier registered successfully',
      );
      onSuccess(saved);
      onOpenChange(false);
    } catch (err) {
      notify.error(
        err instanceof ApiError
          ? err.message
          : isEdit
            ? 'Failed to update supplier'
            : 'Failed to register supplier',
      );
    }
  };

  const nameReg = register('name');
  const mobileReg = register('mobileNumber');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl border-white/80 bg-white/90 backdrop-blur-xl sm:max-w-md dark:border-white/15 dark:bg-slate-900/90">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Supplier' : 'Add Supplier'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Update supplier contact details and address.'
              : 'Register a new supplier for clinic stock purchases and GRNs.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="supplier-name" className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="supplier-name"
              placeholder="e.g. Lanka Pharma Distributors"
              className="h-9 rounded-full border-white/80 bg-white/75 px-4 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
              {...nameReg}
              onChange={(e) => {
                const raw = e.target.value;
                const cleaned = raw.replace(/[^A-Za-z\s]/g, '');
                if (raw !== cleaned) {
                  setNameHintError('Numbers and special characters are not allowed');
                } else {
                  setNameHintError(null);
                }
                setValue('name', cleaned, { shouldValidate: true, shouldDirty: true });
              }}
            />
            {(errors.name?.message || nameHintError) && (
              <p className="text-xs text-destructive">
                {errors.name?.message ?? nameHintError}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="supplier-mobile" className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Mobile Number <span className="text-destructive">*</span>
            </Label>
            <Input
              id="supplier-mobile"
              inputMode="numeric"
              maxLength={10}
              placeholder="e.g. 0771234567"
              className="h-9 rounded-full border-white/80 bg-white/75 px-4 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
              {...mobileReg}
              onChange={(e) => {
                const raw = e.target.value;
                const digitsOnly = raw.replace(/\D/g, '').slice(0, 10);
                if (raw !== digitsOnly) {
                  setMobileHintError('Only 10 digits (0-9) are allowed');
                } else {
                  setMobileHintError(null);
                }
                setValue('mobileNumber', digitsOnly, { shouldValidate: true, shouldDirty: true });
              }}
            />
            {(errors.mobileNumber?.message || mobileHintError) && (
              <p className="text-xs text-destructive">
                {errors.mobileNumber?.message ?? mobileHintError}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="supplier-email" className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Email Address</Label>
            <Input
              id="supplier-email"
              type="email"
              placeholder="orders@supplier.lk (optional)"
              className="h-9 rounded-full border-white/80 bg-white/75 px-4 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
              {...register('email')}
            />
            {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="supplier-address" className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Physical Address</Label>
            <Input
              id="supplier-address"
              placeholder="No. 45, Galle Road, Colombo (optional)"
              className="h-9 rounded-full border-white/80 bg-white/75 px-4 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
              {...register('physicalAddress')}
            />
            {errors.physicalAddress && (
              <p className="text-xs text-destructive">{errors.physicalAddress.message}</p>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="h-9 cursor-pointer rounded-full border-white/80 bg-white/75 px-4 text-xs font-semibold shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-5 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
            >
              {isSubmitting ? 'Saving...' : isEdit ? 'Update Supplier' : 'Save Supplier'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
