import { useEffect } from 'react';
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
import type { StockBrand } from '../types';

const brandSchema = z.object({
  name: z.string().trim().min(1, 'Brand name is required').max(120),
});

type BrandFormValues = z.infer<typeof brandSchema>;

type AddBrandDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (brand: StockBrand) => void;
};

export function AddBrandDialog({ open, onOpenChange, onSuccess }: AddBrandDialogProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<BrandFormValues>({
    resolver: zodResolver(brandSchema),
    defaultValues: { name: '' },
  });

  useEffect(() => {
    if (open) {
      reset({ name: '' });
    }
  }, [open, reset]);

  const onSubmit = async (values: BrandFormValues) => {
    try {
      const created = await api<StockBrand>('/clinic/inventory/brands', {
        method: 'POST',
        toast: false,
        json: { name: values.name },
      });
      notify.success('Brand registered');
      onSuccess(created);
      onOpenChange(false);
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Failed to register brand');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl border-white/80 bg-white/90 backdrop-blur-xl sm:max-w-sm dark:border-white/15 dark:bg-slate-900/90">
        <DialogHeader>
          <DialogTitle>Add Brand</DialogTitle>
          <DialogDescription>Register a manufacturer or pharmaceutical brand.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="brand-name" className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Brand Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="brand-name"
              placeholder="e.g. GSK / SPC / AstraZeneca"
              className="h-9 rounded-full border-white/80 bg-white/75 px-4 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
              {...register('name')}
            />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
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
              {isSubmitting ? 'Saving...' : 'Save Brand'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
