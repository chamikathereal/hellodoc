import { FlaskConical } from 'lucide-react';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_SUBCARD } from '@/features/dashboard/glass';
import { cn } from '@/lib/utils';
import { LAB_ADDITIONAL_COST_TYPES, type LabService } from '../types';

type LabServiceDetailDialogProps = {
  service: LabService | null;
  onOpenChange: (open: boolean) => void;
  onEdit?: (service: LabService) => void;
};

export function LabServiceDetailDialog({
  service,
  onOpenChange,
  onEdit,
}: LabServiceDetailDialogProps) {
  const profitNum = Number(service?.estimatedProfit ?? 0);

  const costTypeLabel = (costType: string) =>
    LAB_ADDITIONAL_COST_TYPES.find((t) => t.value === costType)?.label ?? costType;

  return (
    <Dialog open={Boolean(service)} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-[96vw] max-w-4xl flex-col overflow-hidden rounded-3xl border-white/80 bg-white/90 p-0 shadow-2xl backdrop-blur-2xl sm:max-w-4xl dark:border-white/15 dark:bg-slate-900/90">
        <DialogHeader className="border-b border-white/60 px-6 pt-6 pb-4 dark:border-white/10">
          <div className="flex items-center gap-3 pr-6">
            <div className={GLASS_ICON_CIRCLE}>
              <FlaskConical className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="text-base font-semibold">
                  {service?.name ?? 'Lab Service Details'}
                </DialogTitle>
                {service && (
                  <Badge
                    tone={service.active ? 'active' : 'suspended'}
                    className="gap-1.5 rounded-full px-2.5 py-0.5 font-medium"
                  >
                    <span
                      className={
                        service.active
                          ? 'size-1.5 rounded-full bg-emerald-500'
                          : 'size-1.5 rounded-full bg-slate-400'
                      }
                    />
                    {service.active ? 'Active' : 'Inactive'}
                  </Badge>
                )}
              </div>
              <DialogDescription className="mt-0.5 text-xs">
                {service ? `Service Code: ${service.serviceCode}` : ''}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {service && (
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className={cn(LIQUID_GLASS_SUBCARD, 'p-3.5 hover:bg-white/45 dark:hover:bg-white/[0.04]')}>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Consumables Cost
                </p>
                <p className="mt-1 text-sm font-semibold tabular-nums">
                  LKR {service.itemsCost}
                </p>
              </div>
              <div className={cn(LIQUID_GLASS_SUBCARD, 'p-3.5 hover:bg-white/45 dark:hover:bg-white/[0.04]')}>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Additional Costs
                </p>
                <p className="mt-1 text-sm font-semibold tabular-nums">
                  LKR {service.additionalCostTotal}
                </p>
              </div>
              <div className={cn(LIQUID_GLASS_SUBCARD, 'p-3.5 hover:bg-white/45 dark:hover:bg-white/[0.04]')}>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Selling Price
                </p>
                <p className="mt-1 text-sm font-semibold tabular-nums">
                  LKR {service.sellingPrice}
                </p>
              </div>
              <div className={cn(LIQUID_GLASS_SUBCARD, 'p-3.5 hover:bg-white/45 dark:hover:bg-white/[0.04]')}>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Est. Profit
                </p>
                <p
                  className={cn(
                    'mt-1 text-sm font-semibold tabular-nums',
                    profitNum >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-destructive',
                  )}
                >
                  LKR {service.estimatedProfit}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">
                Lab Consumables ({service.items.length})
              </h3>
              <div className="overflow-hidden rounded-2xl border border-white/65 bg-white/45 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.03]">
                <Table>
                  <TableHeader>
                    <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                      <TableHead className="h-9 py-2 pl-4 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Item
                      </TableHead>
                      <TableHead className="h-9 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Brand
                      </TableHead>
                      <TableHead className="h-9 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Qty
                      </TableHead>
                      <TableHead className="h-9 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Unit Cost
                      </TableHead>
                      <TableHead className="h-9 py-2 pr-4 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Line Cost
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {service.items.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="h-16 text-center text-xs text-muted-foreground">
                          No consumables attached to this lab test.
                        </TableCell>
                      </TableRow>
                    ) : (
                      service.items.map((item) => (
                        <TableRow
                          key={item.id}
                          className="border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                        >
                          <TableCell className="py-2.5 pl-4 whitespace-normal font-medium text-foreground">
                            {item.itemName}{' '}
                            <span className="text-xs font-normal text-muted-foreground">
                              ({item.measurementType})
                            </span>
                          </TableCell>
                          <TableCell className="py-2.5 whitespace-nowrap">
                            {item.stockItemId ? (
                              item.brandName
                            ) : (
                              <Badge tone="pending" className="rounded-full">
                                Not linked
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="py-2.5 whitespace-nowrap text-right tabular-nums">
                            {item.quantity}
                          </TableCell>
                          <TableCell className="py-2.5 whitespace-nowrap text-right tabular-nums">
                            {item.stockItemId ? `LKR ${item.unitBuyingPrice}` : '—'}
                          </TableCell>
                          <TableCell className="py-2.5 pr-4 whitespace-nowrap text-right font-medium tabular-nums">
                            {item.stockItemId ? `LKR ${item.lineCost}` : '—'}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">
                Additional Costs ({service.additionalCosts.length})
              </h3>
              <div className="overflow-hidden rounded-2xl border border-white/65 bg-white/45 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.03]">
                <Table>
                  <TableHeader>
                    <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                      <TableHead className="h-9 py-2 pl-4 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Cost Type
                      </TableHead>
                      <TableHead className="h-9 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Label / Note
                      </TableHead>
                      <TableHead className="h-9 py-2 pr-4 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Amount (LKR)
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {service.additionalCosts.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={3} className="h-16 text-center text-xs text-muted-foreground">
                          No additional overhead costs configured.
                        </TableCell>
                      </TableRow>
                    ) : (
                      service.additionalCosts.map((cost) => (
                        <TableRow
                          key={cost.id}
                          className="border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                        >
                          <TableCell className="py-2.5 pl-4 font-medium text-foreground">
                            {costTypeLabel(cost.costType)}
                          </TableCell>
                          <TableCell className="py-2.5 text-muted-foreground">
                            {cost.label || '—'}
                          </TableCell>
                          <TableCell className="py-2.5 pr-4 text-right font-medium tabular-nums">
                            {cost.amount}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            <div className={cn(LIQUID_GLASS_SUBCARD, 'flex items-center justify-between px-4 py-3 text-sm hover:bg-white/45 dark:hover:bg-white/[0.04]')}>
              <span className="font-medium text-muted-foreground">Total Service Cost</span>
              <span className="font-semibold text-foreground tabular-nums">
                LKR {service.totalServiceCost}
              </span>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 border-t border-white/60 bg-white/40 px-6 py-4 dark:border-white/10 dark:bg-white/[0.02]">
          <Button
            type="button"
            variant="outline"
            className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 dark:border-white/15 dark:bg-white/[0.06]"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          {service && onEdit && (
            <Button
              type="button"
              className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-5 font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
              onClick={() => {
                onOpenChange(false);
                onEdit(service);
              }}
            >
              Edit Lab Service
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
