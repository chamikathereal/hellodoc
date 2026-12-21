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
      <DialogContent className="max-h-[90vh] w-[96vw] max-w-3xl overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle>{service?.name ?? 'Lab Service Details'}</DialogTitle>
            {service && (
              <Badge tone={service.active ? 'active' : 'suspended'}>
                {service.active ? 'Active' : 'Inactive'}
              </Badge>
            )}
          </div>
          <DialogDescription>
            {service ? `Service Code: ${service.serviceCode}` : ''}
          </DialogDescription>
        </DialogHeader>

        {service && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border bg-muted/20 p-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Consumables Cost
                </p>
                <p className="mt-1 font-mono text-sm font-semibold">
                  LKR {service.itemsCost}
                </p>
              </div>
              <div className="rounded-lg border bg-muted/20 p-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Additional Costs
                </p>
                <p className="mt-1 font-mono text-sm font-semibold">
                  LKR {service.additionalCostTotal}
                </p>
              </div>
              <div className="rounded-lg border bg-muted/20 p-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Selling Price
                </p>
                <p className="mt-1 font-mono text-sm font-semibold">
                  LKR {service.sellingPrice}
                </p>
              </div>
              <div className="rounded-lg border bg-muted/20 p-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Est. Profit
                </p>
                <p
                  className={cn(
                    'mt-1 font-mono text-sm font-semibold',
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
              <h3 className="text-sm font-medium">
                Lab Consumables ({service.items.length})
              </h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead>Brand</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Unit Cost (LKR)</TableHead>
                    <TableHead className="text-right">Line Cost (LKR)</TableHead>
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
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">
                          {item.itemName}{' '}
                          <span className="text-xs text-muted-foreground">
                            ({item.measurementType})
                          </span>
                        </TableCell>
                        <TableCell>{item.brandName}</TableCell>
                        <TableCell className="text-right font-mono">{item.quantity}</TableCell>
                        <TableCell className="text-right font-mono">
                          {item.unitBuyingPrice}
                        </TableCell>
                        <TableCell className="text-right font-mono font-medium">
                          {item.lineCost}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-medium">
                Additional Costs ({service.additionalCosts.length})
              </h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cost Type</TableHead>
                    <TableHead>Label / Note</TableHead>
                    <TableHead className="text-right">Amount (LKR)</TableHead>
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
                      <TableRow key={cost.id}>
                        <TableCell className="font-medium">
                          {costTypeLabel(cost.costType)}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {cost.label || '—'}
                        </TableCell>
                        <TableCell className="text-right font-mono font-medium">
                          {cost.amount}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="flex items-center justify-between border-t pt-3 text-sm">
              <span className="text-muted-foreground">Total Service Cost</span>
              <span className="font-mono font-semibold">
                LKR {service.totalServiceCost}
              </span>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {service && onEdit && (
            <Button
              type="button"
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
