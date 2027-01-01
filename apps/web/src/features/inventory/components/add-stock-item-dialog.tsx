import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SearchableSelect } from './searchable-select';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';
import {
  LAB_CONSUMABLE_MEASUREMENT_TYPES,
  MEDICINE_MEASUREMENT_TYPES,
  PACK_UNIT_TYPES,
  STOCK_ITEM_CATEGORIES,
  type StockBrand,
  type StockItem,
  type StockItemCategory,
} from '../types';

const stockItemSchema = z.object({
  brandId: z.string().uuid('Select a brand'),
  category: z.enum(['MEDICINE', 'LAB_CONSUMABLE']),
  name: z.string().trim().min(1, 'Item name is required').max(200),
  measurementType: z.string().min(1, 'Measurement type is required'),
  packUnit: z.string().trim().max(50).optional().default(''),
  unitsPerPack: z.coerce.number().positive('Units per pack must be greater than 0').optional().default(1),
  buyingPrice: z.coerce.number().min(0, 'Buying price cannot be negative'),
  sellingPrice: z.coerce.number().min(0, 'Selling price cannot be negative'),
  reorderLevel: z.coerce.number().min(0, 'Reorder level cannot be negative').optional().default(0),
});

type StockItemFormValues = z.infer<typeof stockItemSchema>;

type AddStockItemDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  brands: StockBrand[];
  item?: StockItem | null;
  defaultValues?: {
    name?: string;
    category?: StockItemCategory;
    measurementType?: string;
  } | null;
  onOpenAddBrand: () => void;
  onSuccess: (item: StockItem) => void;
};

function resolveDefaultLabUnit(unit?: string): string {
  const upper = (unit ?? '').trim().toUpperCase();
  if (upper === 'ML') return LAB_CONSUMABLE_MEASUREMENT_TYPES.find((m) => m.toUpperCase() === 'ML') ?? 'Pieces';
  if (upper === 'L') return LAB_CONSUMABLE_MEASUREMENT_TYPES.find((m) => m.toUpperCase() === 'L') ?? 'Pieces';
  if (upper === 'PCS' || upper === 'PIECE' || upper === 'PIECES') return 'Pieces';
  const exact = LAB_CONSUMABLE_MEASUREMENT_TYPES.find((m) => m.toUpperCase() === upper);
  return exact ?? 'Pieces';
}

export function AddStockItemDialog({
  open,
  onOpenChange,
  brands,
  item,
  defaultValues,
  onOpenAddBrand,
  onSuccess,
}: AddStockItemDialogProps) {
  const isEdit = Boolean(item);
  const availableBrands = brands.filter((b) => b.active || b.id === item?.brandId);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<StockItemFormValues>({
    resolver: zodResolver(stockItemSchema) as never,
    defaultValues: {
      brandId: '',
      category: 'MEDICINE',
      name: '',
      measurementType: 'Tablets',
      packUnit: '',
      unitsPerPack: 1,
      buyingPrice: 0,
      sellingPrice: 0,
      reorderLevel: 0,
    },
  });

  const [units, setUnits] = useState<
    Array<{ key: string; unitName: string; conversionFactor: string; sellingPrice: string }>
  >([]);

  useEffect(() => {
    if (open) {
      if (item) {
        reset({
          brandId: item.brandId,
          category: item.category ?? 'MEDICINE',
          name: item.name,
          measurementType: item.measurementType,
          packUnit: item.packUnit ?? '',
          unitsPerPack: Number(item.unitsPerPack ?? 1),
          buyingPrice: Number(item.buyingPrice),
          sellingPrice: Number(item.sellingPrice),
          reorderLevel: Number(item.reorderLevel ?? 0),
        });
        if (item.units && item.units.length > 0) {
          setUnits(
            item.units.map((u) => ({
              key: u.id ?? crypto.randomUUID(),
              unitName: u.unitName,
              conversionFactor: String(u.conversionFactor),
              sellingPrice: u.sellingPrice ?? '',
            })),
          );
        } else if (item.packUnit && Number(item.unitsPerPack ?? 1) > 1) {
          setUnits([
            {
              key: crypto.randomUUID(),
              unitName: item.packUnit,
              conversionFactor: String(item.unitsPerPack),
              sellingPrice: '',
            },
          ]);
        } else {
          setUnits([]);
        }
      } else {
        const defaultCategory = defaultValues?.category ?? 'MEDICINE';
        const defaultUnit =
          defaultCategory === 'LAB_CONSUMABLE'
            ? resolveDefaultLabUnit(defaultValues?.measurementType)
            : (defaultValues?.measurementType ?? 'Tablets');
        reset({
          brandId: availableBrands[0]?.id ?? '',
          category: defaultCategory,
          name: defaultValues?.name ?? '',
          measurementType: defaultUnit,
          packUnit: '',
          unitsPerPack: 1,
          buyingPrice: 0,
          sellingPrice: 0,
          reorderLevel: 0,
        });
        setUnits([]);
      }
    }
  }, [open, item, brands, reset]);

  const brandId = watch('brandId');
  const category = watch('category');
  const measurementType = watch('measurementType');

  const categoryMeasurementTypes: readonly string[] =
    category === 'LAB_CONSUMABLE'
      ? LAB_CONSUMABLE_MEASUREMENT_TYPES
      : MEDICINE_MEASUREMENT_TYPES;
  const measurementOptions =
    measurementType && !categoryMeasurementTypes.includes(measurementType)
      ? [measurementType, ...categoryMeasurementTypes]
      : categoryMeasurementTypes;

  const onSubmit = async (values: StockItemFormValues) => {
    const normalizedUnits = units
      .map((u) => ({
        unitName: u.unitName.trim(),
        conversionFactor: Number(u.conversionFactor),
        sellingPrice: u.sellingPrice.trim() ? Number(u.sellingPrice) : null,
      }))
      .filter(
        (u) =>
          u.unitName.length > 0 &&
          u.unitName.toLowerCase() !== values.measurementType.trim().toLowerCase() &&
          Number.isFinite(u.conversionFactor) &&
          u.conversionFactor > 0,
      );
    const primaryPack = normalizedUnits[0];
    const payload = {
      ...values,
      packUnit: primaryPack?.unitName ?? '',
      unitsPerPack: primaryPack?.conversionFactor ?? 1,
      units: normalizedUnits,
    };
    try {
      const saved = isEdit && item
        ? await api<StockItem>(`/clinic/inventory/stock-items/${item.id}`, {
            method: 'PATCH',
            toast: false,
            json: payload,
          })
        : await api<StockItem>('/clinic/inventory/stock-items', {
            method: 'POST',
            toast: false,
            json: payload,
          });
      notify.success(
        isEdit
          ? 'Stock item updated'
          : 'Stock item registered (initial stock: 0)',
      );
      onSuccess(saved);
      onOpenChange(false);
    } catch (err) {
      notify.error(
        err instanceof ApiError
          ? err.message
          : isEdit
            ? 'Failed to update stock item'
            : 'Failed to register stock item',
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl border-white/80 bg-white/90 backdrop-blur-xl sm:max-w-2xl dark:border-white/15 dark:bg-slate-900/90">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Stock Item' : 'Add Stock Item'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Update item details, buying price, or selling price.'
              : 'Register a new medicine or consumable. Initial stock amount starts at 0 until a GRN is created.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Brand <span className="text-destructive">*</span>
                </Label>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0 text-xs font-semibold text-[var(--doctor-accent-text,#2563EB)]"
                  onClick={onOpenAddBrand}
                >
                  + New Brand
                </Button>
              </div>
              <SearchableSelect
                value={brandId}
                onValueChange={(v) => setValue('brandId', v, { shouldValidate: true })}
                options={availableBrands.map((b) => ({
                  value: b.id,
                  label: b.active ? b.name : `${b.name} (Inactive)`,
                }))}
                placeholder={availableBrands.length ? 'Select brand' : 'No active brands yet'}
                searchPlaceholder="Search brand..."
                triggerClassName="h-9 rounded-full border-white/80 bg-white/75 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
              />
              {errors.brandId && (
                <p className="text-xs text-destructive">{errors.brandId.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Item Category <span className="text-destructive">*</span>
              </Label>
              <Select
                value={category}
                onValueChange={(v) => {
                  const nextCategory = v as StockItemCategory;
                  setValue('category', nextCategory, { shouldValidate: true });
                  const nextList: readonly string[] =
                    nextCategory === 'LAB_CONSUMABLE'
                      ? LAB_CONSUMABLE_MEASUREMENT_TYPES
                      : MEDICINE_MEASUREMENT_TYPES;
                  if (!nextList.includes(measurementType)) {
                    setValue('measurementType', nextList[0], { shouldValidate: true });
                  }
                }}
              >
                <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/75 px-3.5 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]">
                  <SelectValue placeholder="Select item category" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/95 backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                  {STOCK_ITEM_CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.category && (
                <p className="text-xs text-destructive">{errors.category.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="item-name" className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Item Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="item-name"
                placeholder="e.g. Paracetamol 500mg"
                className="h-9 rounded-full border-white/80 bg-white/75 px-4 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
                {...register('name')}
              />
              {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Base / Dispense Unit <span className="text-destructive">*</span>
              </Label>
              <SearchableSelect
                value={measurementType}
                onValueChange={(v) => setValue('measurementType', v, { shouldValidate: true })}
                options={measurementOptions.map((m) => ({ value: m, label: m }))}
                placeholder="Select measurement type"
                searchPlaceholder="Search unit (e.g. Tablets, ml, Tubes)..."
                listClassName="max-h-[152px]"
                triggerClassName="h-9 rounded-full border-white/80 bg-white/75 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
              />
              <p className="text-[11px] text-muted-foreground">
                Smallest unit dispensed in prescriptions &amp; POS (prices &amp; stock tracked in this unit).
              </p>
              {errors.measurementType && (
                <p className="text-xs text-destructive">{errors.measurementType.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-2.5 rounded-2xl border border-white/75 bg-white/55 p-3.5 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Label className="text-xs font-semibold">Packaging Units (Optional — e.g. Card, Box)</Label>
                <p className="text-[11px] text-muted-foreground">
                  Define how many {measurementType || 'base units'} are in each pack for GRN &amp; POS.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 cursor-pointer gap-1 rounded-full border-white/80 bg-white/75 px-3 text-xs font-semibold shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                onClick={() => {
                  const used = new Set(units.map((u) => u.unitName));
                  const nextName =
                    PACK_UNIT_TYPES.find((t) => !used.has(t) && t !== measurementType) ?? 'Box';
                  setUnits((prev) => [
                    ...prev,
                    {
                      key: crypto.randomUUID(),
                      unitName: nextName,
                      conversionFactor: nextName === 'Box' ? '100' : '10',
                      sellingPrice: '',
                    },
                  ]);
                }}
              >
                <Plus className="size-3.5" />
                Add Unit
              </Button>
            </div>

            {units.length === 0 ? (
              <p className="text-[11px] italic text-muted-foreground">
                Base unit only ({measurementType || 'Unit'}). Click &ldquo;+ Add Unit&rdquo; to add Card, Box, etc.
              </p>
            ) : (
              <div className="space-y-2">
                {units.map((u, idx) => (
                  <div
                    key={u.key}
                    className="grid grid-cols-1 gap-2 rounded-md border bg-background p-2 sm:grid-cols-[1.2fr_1fr_1fr_auto]"
                  >
                    <div className="space-y-1">
                      <Label className="text-[11px]">Pack Unit</Label>
                      <Select
                        value={u.unitName}
                        onValueChange={(v) =>
                          setUnits((prev) =>
                            prev.map((row) => (row.key === u.key ? { ...row, unitName: v } : row)),
                          )
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(u.unitName && !(PACK_UNIT_TYPES as readonly string[]).includes(u.unitName)
                            ? [u.unitName, ...PACK_UNIT_TYPES]
                            : PACK_UNIT_TYPES
                          ).map((opt) => (
                            <SelectItem key={opt} value={opt}>
                              {opt}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px]">
                        {measurementType || 'Units'} / {u.unitName || `Unit ${idx + 1}`}
                      </Label>
                      <Input
                        type="number"
                        step="1"
                        min="1"
                        className="h-8 text-xs"
                        value={u.conversionFactor}
                        onChange={(e) =>
                          setUnits((prev) =>
                            prev.map((row) =>
                              row.key === u.key ? { ...row, conversionFactor: e.target.value } : row,
                            ),
                          )
                        }
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px]">Pack Sell Price (Optional)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Auto (Base × Qty)"
                        className="h-8 text-xs"
                        value={u.sellingPrice}
                        onChange={(e) =>
                          setUnits((prev) =>
                            prev.map((row) =>
                              row.key === u.key ? { ...row, sellingPrice: e.target.value } : row,
                            ),
                          )
                        }
                      />
                    </div>

                    <div className="flex items-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => setUnits((prev) => prev.filter((row) => row.key !== u.key))}
                        aria-label={`Remove ${u.unitName}`}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="buying-price" className="text-xs">
                Buying / {measurementType || 'Unit'} (LKR)
              </Label>
              <Input
                id="buying-price"
                type="number"
                step="0.01"
                min="0"
                className="h-9 rounded-full border-white/80 bg-white/75 px-4 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
                {...register('buyingPrice')}
              />
              {errors.buyingPrice && (
                <p className="text-xs text-destructive">{errors.buyingPrice.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="selling-price" className="text-xs">
                Selling / {measurementType || 'Unit'} (LKR)
              </Label>
              <Input
                id="selling-price"
                type="number"
                step="0.01"
                min="0"
                className="h-9 rounded-full border-white/80 bg-white/75 px-4 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
                {...register('sellingPrice')}
              />
              {errors.sellingPrice && (
                <p className="text-xs text-destructive">{errors.sellingPrice.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reorder-level" className="text-xs">
                Reorder Level (Alert)
              </Label>
              <Input
                id="reorder-level"
                type="number"
                step="1"
                min="0"
                placeholder="e.g. 50"
                className="h-9 rounded-full border-white/80 bg-white/75 px-4 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
                {...register('reorderLevel')}
              />
              {errors.reorderLevel && (
                <p className="text-xs text-destructive">{errors.reorderLevel.message}</p>
              )}
            </div>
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
              disabled={isSubmitting || brands.length === 0}
              className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-5 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
            >
              {isSubmitting ? 'Saving...' : isEdit ? 'Update Item' : 'Save Item'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
