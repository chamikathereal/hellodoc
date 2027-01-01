import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical, Plus, Trash2 } from 'lucide-react';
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
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_SUBCARD } from '@/features/dashboard/glass';
import { AddBrandDialog } from '@/features/inventory/components/add-brand-dialog';
import { AddStockItemDialog } from '@/features/inventory/components/add-stock-item-dialog';
import { SearchableSelect } from '@/features/inventory/components/searchable-select';
import type { StockBrand, StockItem } from '@/features/inventory/types';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import {
  LAB_ADDITIONAL_COST_TYPES,
  type LabAdditionalCostType,
  type LabService,
} from '../types';

type DraftItemRow = {
  key: string;
  stockItemId: string;
  templateItemName: string;
  measurementType: string;
  quantity: string;
};

type DraftAdditionalCostRow = {
  key: string;
  costType: LabAdditionalCostType;
  label: string;
  amount: string;
};

type LabServiceDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  consumables: StockItem[];
  service?: LabService | null;
  onSuccess: (service: LabService) => void;
};

function makeKey() {
  return Math.random().toString(36).slice(2, 10);
}

function previewLabCodeTag(name: string): string {
  const rawWords = name
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const filler = new Set(['TEST', 'TESTS', 'ASSAY', 'CHECK']);
  const words =
    rawWords.length > 1 && filler.has(rawWords[rawWords.length - 1])
      ? rawWords.slice(0, -1)
      : rawWords;
  if (words.length === 0) return 'GEN';
  if (words.length === 1) return words[0].slice(0, 4);
  if (words.length === 2) return `${words[0].slice(0, 2)}${words[1].slice(0, 2)}`;
  return words
    .slice(0, 4)
    .map((w) => w[0])
    .join('');
}

export function LabServiceDialog({
  open,
  onOpenChange,
  consumables,
  service,
  onSuccess,
}: LabServiceDialogProps) {
  const queryClient = useQueryClient();
  const isEdit = Boolean(service);
  const [name, setName] = useState('');
  const [sellingPrice, setSellingPrice] = useState('0');
  const [items, setItems] = useState<DraftItemRow[]>([]);
  const [additionalCosts, setAdditionalCosts] = useState<DraftAdditionalCostRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [addStockTargetRowKey, setAddStockTargetRowKey] = useState<string | null>(null);
  const [addStockDefaults, setAddStockDefaults] = useState<{
    name: string;
    category: 'LAB_CONSUMABLE';
    measurementType: string;
  } | null>(null);
  const [addBrandOpen, setAddBrandOpen] = useState(false);

  const { data: brandsData } = useQuery({
    queryKey: ['inventory-brands', 'activeOnly'],
    queryFn: () => api<{ items: StockBrand[] }>('/clinic/inventory/brands?activeOnly=true'),
    enabled: open,
  });
  const brands = brandsData?.items ?? [];

  useEffect(() => {
    if (!open) return;
    if (service) {
      setName(service.name);
      setSellingPrice(String(Number(service.sellingPrice)));
      setItems(
        service.items.map((i) => ({
          key: makeKey(),
          stockItemId: i.stockItemId ?? '',
          templateItemName: i.templateItemName ?? (!i.stockItemId ? i.itemName : ''),
          measurementType: i.measurementType || 'PCS',
          quantity: String(i.quantity),
        })),
      );
      setAdditionalCosts(
        service.additionalCosts.map((c) => ({
          key: makeKey(),
          costType: c.costType,
          label: c.label ?? '',
          amount: String(Number(c.amount)),
        })),
      );
    } else {
      setName('');
      setSellingPrice('0');
      setItems([]);
      setAdditionalCosts([]);
    }
  }, [open, service]);

  const consumableMap = useMemo(() => {
    const map = new Map<string, StockItem>();
    for (const c of consumables) {
      map.set(c.id, c);
    }
    return map;
  }, [consumables]);

  const preview = useMemo(() => {
    const itemsCost = items.reduce((sum, row) => {
      const stock = consumableMap.get(row.stockItemId);
      const qty = Number(row.quantity) || 0;
      const unitCost = stock ? Number(stock.buyingPrice) : 0;
      return sum + qty * unitCost;
    }, 0);

    const additionalTotal = additionalCosts.reduce(
      (sum, row) => sum + (Number(row.amount) || 0),
      0,
    );
    const totalCost = itemsCost + additionalTotal;
    const sell = Number(sellingPrice) || 0;
    const profit = sell - totalCost;
    return {
      itemsCost,
      additionalTotal,
      totalCost,
      profit,
    };
  }, [items, additionalCosts, sellingPrice, consumableMap]);

  const addItemRow = () => {
    setItems((prev) => [
      ...prev,
      { key: makeKey(), stockItemId: '', templateItemName: '', measurementType: 'PCS', quantity: '1' },
    ]);
  };

  const removeItemRow = (key: string) => {
    setItems((prev) => prev.filter((r) => r.key !== key));
  };

  const addCostRow = () => {
    setAdditionalCosts((prev) => [
      ...prev,
      { key: makeKey(), costType: 'MACHINE_USAGE', label: '', amount: '0' },
    ]);
  };

  const removeCostRow = (key: string) => {
    setAdditionalCosts((prev) => prev.filter((r) => r.key !== key));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      notify.error('Test name is required');
      return;
    }

    const parsedSell = Number(sellingPrice);
    if (!Number.isFinite(parsedSell) || parsedSell < 0) {
      notify.error('Selling price cannot be negative');
      return;
    }

    const normalizedItems: {
      stockItemId?: string;
      templateItemName?: string;
      measurementType?: string;
      quantity: number;
    }[] = [];
    const seenStockIds = new Set<string>();
    for (const row of items) {
      const hasTemplateName = Boolean(row.templateItemName.trim());
      if (!row.stockItemId && !hasTemplateName) {
        notify.error('Select a lab consumable for every attached item row');
        return;
      }
      if (row.stockItemId) {
        if (seenStockIds.has(row.stockItemId)) {
          notify.error('Duplicate consumable item selected');
          return;
        }
        seenStockIds.add(row.stockItemId);
      }
      const qty = Number(row.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        notify.error('Item quantity must be greater than 0');
        return;
      }
      normalizedItems.push({
        ...(row.stockItemId ? { stockItemId: row.stockItemId } : {}),
        ...(hasTemplateName
          ? {
              templateItemName: row.templateItemName.trim(),
              measurementType: row.measurementType || 'PCS',
            }
          : {}),
        quantity: qty,
      });
    }

    const normalizedCosts: {
      costType: LabAdditionalCostType;
      label?: string;
      amount: number;
    }[] = [];
    for (const row of additionalCosts) {
      const amount = Number(row.amount);
      if (!Number.isFinite(amount) || amount < 0) {
        notify.error('Additional cost amount cannot be negative');
        return;
      }
      normalizedCosts.push({
        costType: row.costType,
        ...(row.label.trim() ? { label: row.label.trim() } : {}),
        amount,
      });
    }

    const payload = {
      name: name.trim(),
      sellingPrice: parsedSell,
      items: normalizedItems,
      additionalCosts: normalizedCosts,
    };

    setSubmitting(true);
    try {
      const saved =
        isEdit && service
          ? await api<LabService>(`/clinic/lab/services/${service.id}`, {
              method: 'PATCH',
              toast: false,
              json: payload,
            })
          : await api<LabService>('/clinic/lab/services', {
              method: 'POST',
              toast: false,
              json: payload,
            });
      notify.success(isEdit ? 'Lab service updated' : 'Lab service created');
      onSuccess(saved);
      onOpenChange(false);
    } catch (err) {
      notify.error(
        err instanceof ApiError
          ? err.message
          : isEdit
            ? 'Failed to update lab service'
            : 'Failed to create lab service',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col overflow-hidden rounded-3xl border-white/80 bg-white/90 p-0 shadow-2xl backdrop-blur-2xl sm:max-w-2xl dark:border-white/15 dark:bg-slate-900/90">
        <form onSubmit={handleSubmit} className="flex max-h-[90vh] flex-col">
          <DialogHeader className="border-b border-white/60 px-6 pt-6 pb-4 dark:border-white/10">
            <div className="flex items-center gap-3">
              <div className={GLASS_ICON_CIRCLE}>
                <FlaskConical className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
              </div>
              <div>
                <DialogTitle className="text-base font-semibold">
                  {isEdit ? 'Edit Lab Service' : 'Add Lab Service'}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs">
                  Configure lab test pricing, attached consumables, and additional cost lines.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="lab-service-name" className="text-xs font-semibold">
                  Test Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="lab-service-name"
                  placeholder="e.g. Dengue NS1 Test"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-9 rounded-full border-white/80 bg-white/75 shadow-2xs dark:border-white/15 dark:bg-slate-950/55"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lab-selling-price" className="text-xs font-semibold">
                  Selling Price (LKR) <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="lab-selling-price"
                  type="number"
                  step="0.01"
                  min="0"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="h-9 rounded-full border-white/80 bg-white/75 tabular-nums shadow-2xs dark:border-white/15 dark:bg-slate-950/55"
                />
              </div>

              <div className="flex items-center justify-between rounded-full border border-white/75 bg-white/55 px-4 py-2 backdrop-blur-sm sm:col-span-3 dark:border-white/12 dark:bg-white/[0.04]">
                <span className="text-xs font-medium text-muted-foreground">Service Code</span>
                <span className="text-xs font-semibold text-foreground tabular-nums">
                  {isEdit && service
                    ? service.serviceCode
                    : `Auto: LAB-${previewLabCodeTag(name)}-###`}
                </span>
              </div>
            </div>

            <div className={cn(LIQUID_GLASS_SUBCARD, 'overflow-hidden p-0 hover:bg-white/45 dark:hover:bg-white/[0.04]')}>
              <div className="flex items-center justify-between border-b border-white/55 px-4 py-3 dark:border-white/10">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-foreground">Attached Lab Consumables</h4>
                  {items.length > 0 ? (
                    <span className="rounded-full bg-white/70 px-2 py-0.5 text-[11px] font-semibold text-muted-foreground tabular-nums dark:bg-white/10">
                      {items.length}
                    </span>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 cursor-pointer rounded-full border-white/80 bg-white/75 px-3 text-xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  onClick={addItemRow}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Item
                </Button>
              </div>

              {items.length === 0 ? (
                <p className="px-4 py-5 text-center text-xs text-muted-foreground">
                  No consumables attached yet.
                </p>
              ) : (
                <div className="divide-y divide-white/50 dark:divide-white/10">
                  {items.map((row) => {
                    const selected = consumableMap.get(row.stockItemId);
                    const lineCost =
                      (Number(row.quantity) || 0) * (selected ? Number(selected.buyingPrice) : 0);
                    return (
                      <div
                        key={row.key}
                        className="space-y-2 px-4 py-3 transition-colors hover:bg-white/40 dark:hover:bg-white/[0.03]"
                      >
                        {!row.stockItemId && (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            {row.templateItemName ? (
                              <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                <span className="size-1.5 shrink-0 rounded-full bg-amber-500" />
                                <span className="truncate">
                                  Required: {row.templateItemName} ({row.measurementType}) · Not linked
                                </span>
                              </span>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">
                                Not in inventory?
                              </span>
                            )}
                            <button
                              type="button"
                              className="inline-flex shrink-0 cursor-pointer items-center rounded-full border border-[var(--doctor-accent,#2563EB)]/20 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[var(--doctor-accent-text,#2563EB)] transition-colors hover:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]"
                              onClick={() => {
                                setAddStockTargetRowKey(row.key);
                                setAddStockDefaults({
                                  name: row.templateItemName || '',
                                  category: 'LAB_CONSUMABLE',
                                  measurementType: row.measurementType || 'PCS',
                                });
                              }}
                            >
                              + Add to Inventory
                            </button>
                          </div>
                        )}
                        <div className="grid grid-cols-12 items-center gap-2">
                          <div className="col-span-12 sm:col-span-6">
                            <SearchableSelect
                              value={row.stockItemId}
                              onValueChange={(val) =>
                                setItems((prev) =>
                                  prev.map((r) =>
                                    r.key === row.key ? { ...r, stockItemId: val } : r,
                                  ),
                                )
                              }
                              options={consumables.map((c) => ({
                                value: c.id,
                                label: `${c.name} (${c.brandName}) · LKR ${c.buyingPrice}/${c.measurementType}`,
                              }))}
                              placeholder={
                                row.templateItemName
                                  ? `Link stock for "${row.templateItemName}"...`
                                  : consumables.length
                                    ? 'Select lab consumable'
                                    : 'No LAB_CONSUMABLE items in Stock Master'
                              }
                              searchPlaceholder="Search consumable..."
                              triggerClassName="rounded-full border-white/80 bg-white/80 shadow-2xs dark:border-white/15 dark:bg-slate-950/55"
                            />
                          </div>
                          <div className="col-span-5 sm:col-span-2">
                            <Input
                              type="number"
                              step="0.01"
                              min="0.01"
                              placeholder="Qty"
                              value={row.quantity}
                              onChange={(e) =>
                                setItems((prev) =>
                                  prev.map((r) =>
                                    r.key === row.key ? { ...r, quantity: e.target.value } : r,
                                  ),
                                )
                              }
                              className="h-9 rounded-full border-white/80 bg-white/80 tabular-nums dark:border-white/15 dark:bg-slate-950/55"
                            />
                          </div>
                          <div className="col-span-5 text-right text-xs text-muted-foreground tabular-nums sm:col-span-3">
                            LKR {lineCost.toFixed(2)}
                          </div>
                          <div className="col-span-2 text-right sm:col-span-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 cursor-pointer rounded-full text-destructive hover:bg-destructive/10"
                              onClick={() => removeItemRow(row.key)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className={cn(LIQUID_GLASS_SUBCARD, 'overflow-hidden p-0 hover:bg-white/45 dark:hover:bg-white/[0.04]')}>
              <div className="flex items-center justify-between border-b border-white/55 px-4 py-3 dark:border-white/10">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-foreground">Additional Cost Lines</h4>
                  {additionalCosts.length > 0 ? (
                    <span className="rounded-full bg-white/70 px-2 py-0.5 text-[11px] font-semibold text-muted-foreground tabular-nums dark:bg-white/10">
                      {additionalCosts.length}
                    </span>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 cursor-pointer rounded-full border-white/80 bg-white/75 px-3 text-xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  onClick={addCostRow}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Additional
                </Button>
              </div>

              {additionalCosts.length === 0 ? (
                <p className="px-4 py-5 text-center text-xs text-muted-foreground">
                  No additional cost lines added.
                </p>
              ) : (
                <div className="divide-y divide-white/50 dark:divide-white/10">
                  {additionalCosts.map((row) => (
                    <div
                      key={row.key}
                      className="grid grid-cols-12 items-center gap-2 px-4 py-3 transition-colors hover:bg-white/40 dark:hover:bg-white/[0.03]"
                    >
                      <div className="col-span-12 sm:col-span-4">
                        <Select
                          value={row.costType}
                          onValueChange={(val) =>
                            setAdditionalCosts((prev) =>
                              prev.map((r) =>
                                r.key === row.key
                                  ? { ...r, costType: val as LabAdditionalCostType }
                                  : r,
                              ),
                            )
                          }
                        >
                          <SelectTrigger className="h-9 rounded-full border-white/80 bg-white/80 dark:border-white/15 dark:bg-slate-950/55">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="rounded-2xl border-white/80 bg-white/95 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                            {LAB_ADDITIONAL_COST_TYPES.map((t) => (
                              <SelectItem key={t.value} value={t.value} className="rounded-xl">
                                {t.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="col-span-6 sm:col-span-4">
                        <Input
                          placeholder="Note (optional)"
                          value={row.label}
                          onChange={(e) =>
                            setAdditionalCosts((prev) =>
                              prev.map((r) =>
                                r.key === row.key ? { ...r, label: e.target.value } : r,
                              ),
                            )
                          }
                          className="h-9 rounded-full border-white/80 bg-white/80 dark:border-white/15 dark:bg-slate-950/55"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-3">
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="Amount"
                          value={row.amount}
                          onChange={(e) =>
                            setAdditionalCosts((prev) =>
                              prev.map((r) =>
                                r.key === row.key ? { ...r, amount: e.target.value } : r,
                              ),
                            )
                          }
                          className="h-9 rounded-full border-white/80 bg-white/80 tabular-nums dark:border-white/15 dark:bg-slate-950/55"
                        />
                      </div>
                      <div className="col-span-2 text-right sm:col-span-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 cursor-pointer rounded-full text-destructive hover:bg-destructive/10"
                          onClick={() => removeCostRow(row.key)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-white/60 bg-white/55 px-6 py-3 backdrop-blur-sm sm:grid-cols-4 dark:border-white/10 dark:bg-white/[0.03]">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Items Cost
              </p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums">
                LKR {preview.itemsCost.toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Additional Cost
              </p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums">
                LKR {preview.additionalTotal.toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Total Test Cost
              </p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums">
                LKR {preview.totalCost.toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Estimated Profit
              </p>
              <p
                className={cn(
                  'mt-0.5 text-sm font-bold tabular-nums',
                  preview.profit >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-destructive',
                )}
              >
                LKR {preview.profit.toFixed(2)}
              </p>
            </div>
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
              {submitting ? 'Saving...' : isEdit ? 'Update Lab Service' : 'Save Lab Service'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>

      <AddStockItemDialog
        open={Boolean(addStockTargetRowKey)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setAddStockTargetRowKey(null);
            setAddStockDefaults(null);
          }
        }}
        brands={brands}
        defaultValues={addStockDefaults}
        onOpenAddBrand={() => setAddBrandOpen(true)}
        onSuccess={(createdItem) => {
          const targetKey = addStockTargetRowKey;
          setAddStockTargetRowKey(null);
          setAddStockDefaults(null);
          void queryClient.invalidateQueries({ queryKey: ['inventory-stock-items'] });
          if (targetKey) {
            setItems((prev) =>
              prev.map((r) => (r.key === targetKey ? { ...r, stockItemId: createdItem.id } : r)),
            );
          }
        }}
      />

      <AddBrandDialog
        open={addBrandOpen}
        onOpenChange={setAddBrandOpen}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ['inventory-brands'] });
        }}
      />
    </Dialog>
  );
}
