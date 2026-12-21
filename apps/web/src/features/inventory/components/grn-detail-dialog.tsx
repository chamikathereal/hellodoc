import { useQuery } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { api } from '@/lib/api';
import type { GrnDetailResponse } from '../types';

type GrnDetailDialogProps = {
  grnId: string | null;
  onOpenChange: (open: boolean) => void;
};

export function GrnDetailDialog({ grnId, onOpenChange }: GrnDetailDialogProps) {
  const { data, isLoading } = useQuery({
    queryKey: ['inventory-grn-detail', grnId],
    enabled: Boolean(grnId),
    queryFn: () => api<GrnDetailResponse>(`/clinic/inventory/grns/${grnId}`),
  });

  return (
    <Dialog open={Boolean(grnId)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[96vw] max-w-6xl overflow-y-auto sm:max-w-6xl">
        <DialogHeader>
          <DialogTitle>{data ? data.grn.grnNumber : 'GRN Details'}</DialogTitle>
          <DialogDescription>
            {data
              ? `${data.grn.supplierName} · ${new Date(data.grn.createdAt).toLocaleString('en-LK')}`
              : 'Loading GRN line items...'}
          </DialogDescription>
        </DialogHeader>

        {isLoading || !data ? (
          <div className="py-8 text-center text-sm text-muted-foreground">Loading...</div>
        ) : (
          <div className="space-y-4">
            {data.grn.notes && (
              <p className="rounded-md bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
                Notes: {data.grn.notes}
              </p>
            )}

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead>Brand</TableHead>
                  <TableHead>Batch No</TableHead>
                  <TableHead className="whitespace-nowrap">Mfg Date</TableHead>
                  <TableHead className="whitespace-nowrap">Expiry Date</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="whitespace-nowrap text-right">Buying (LKR)</TableHead>
                  <TableHead className="whitespace-nowrap text-right">Selling (LKR)</TableHead>
                  <TableHead className="whitespace-nowrap text-right">Line Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">
                      {item.itemName}{' '}
                      <span className="text-xs text-muted-foreground">
                        ({item.measurementType})
                      </span>
                    </TableCell>
                    <TableCell>{item.brandName}</TableCell>
                    <TableCell className="font-mono text-xs whitespace-nowrap">{item.batchNumber ?? '—'}</TableCell>
                    <TableCell className="font-mono text-xs whitespace-nowrap">{item.manufactureDate ?? '—'}</TableCell>
                    <TableCell className="font-mono text-xs whitespace-nowrap">{item.expiryDate ?? '—'}</TableCell>
                    <TableCell className="text-right">{item.quantity}</TableCell>
                    <TableCell className="text-right font-mono">{item.buyingPrice}</TableCell>
                    <TableCell className="text-right font-mono">{item.sellingPrice}</TableCell>
                    <TableCell className="text-right font-mono font-medium">
                      {item.lineTotal}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="flex justify-end border-t pt-3 font-mono text-base font-semibold">
              Total: LKR {data.grn.totalAmount}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
