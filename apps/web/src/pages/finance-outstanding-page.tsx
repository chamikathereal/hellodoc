import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Loader2, Wallet } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { DoctorPayoutDialog } from '@/features/finance/doctor-payout-dialog';
import {
  formatAmount,
  formatLkr,
  formatLkrCompact,
  useInvalidateAllFinance,
  useOutstanding,
} from '@/features/finance/finance-api';

type SectionTab = 'INVOICES' | 'SUPPLIERS' | 'DOCTORS' | 'LAB';

export function FinanceOutstandingPage() {
  const { data, isLoading } = useOutstanding();
  const invalidateAllFinance = useInvalidateAllFinance();
  const [tab, setTab] = useState<SectionTab>('INVOICES');
  const [payoutTarget, setPayoutTarget] = useState<{
    doctorId: string;
    doctorName: string;
    balance: number;
  } | null>(null);

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Outstanding</h1>
        <p className="text-sm text-muted-foreground">
          Global summary of receivables (unpaid invoices) and payables (suppliers, doctors, pending lab expenses).
        </p>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-emerald-600">
              Total Receivables (Invoices)
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-bold text-emerald-600 tabular-nums" title={formatLkr(summary?.totalReceivables ?? 0)}>
            {isLoading ? '…' : formatLkrCompact(summary?.totalReceivables ?? 0)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-rose-600">
              Total Payables
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-bold text-rose-600 tabular-nums" title={formatLkr(summary?.totalPayables ?? 0)}>
            {isLoading ? '…' : formatLkrCompact(summary?.totalPayables ?? 0)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Payable Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-0.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Suppliers</span>
              <span className="font-medium tabular-nums" title={formatLkr(summary?.supplierPayables ?? 0)}>{formatLkrCompact(summary?.supplierPayables ?? 0)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Doctors</span>
              <span className="font-medium tabular-nums" title={formatLkr(summary?.doctorPayables ?? 0)}>{formatLkrCompact(summary?.doctorPayables ?? 0)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Lab Expenses</span>
              <span className="font-medium tabular-nums" title={formatLkr(summary?.labPayables ?? 0)}>{formatLkrCompact(summary?.labPayables ?? 0)}</span>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-slate-900 text-white">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-slate-300">
              Net Position (Recv − Pay)
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-bold tabular-nums" title={formatLkr(summary?.netPosition ?? 0)}>
            {isLoading ? '…' : formatLkrCompact(summary?.netPosition ?? 0)}
          </CardContent>
        </Card>
      </div>

      {/* Drill-down tabs */}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={tab === 'INVOICES' ? 'default' : 'outline'}
          className="h-8 rounded-full px-3 text-xs"
          onClick={() => setTab('INVOICES')}
        >
          Receivables · Invoices ({data?.receivables.count ?? 0})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'SUPPLIERS' ? 'default' : 'outline'}
          className="h-8 rounded-full px-3 text-xs"
          onClick={() => setTab('SUPPLIERS')}
        >
          Payables · Suppliers ({data?.payables.suppliers.count ?? 0})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'DOCTORS' ? 'default' : 'outline'}
          className="h-8 rounded-full px-3 text-xs"
          onClick={() => setTab('DOCTORS')}
        >
          Payables · Doctors ({data?.payables.doctors.count ?? 0})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'LAB' ? 'default' : 'outline'}
          className="h-8 rounded-full px-3 text-xs"
          onClick={() => setTab('LAB')}
        >
          Payables · Lab Expenses ({data?.payables.labExpenses.count ?? 0})
        </Button>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Loading outstanding balances…
          </div>
        ) : tab === 'INVOICES' ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead className="text-[11px]">INVOICE #</TableHead>
                <TableHead className="text-[11px]">PATIENT</TableHead>
                <TableHead className="text-[11px]">STATUS</TableHead>
                <TableHead className="text-right text-[11px]">TOTAL (LKR)</TableHead>
                <TableHead className="text-right text-[11px]">PAID (NET) (LKR)</TableHead>
                <TableHead className="text-right text-[11px]">BALANCE (LKR)</TableHead>
                <TableHead className="text-right text-[11px]">ACTION</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.receivables.items ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                    No unpaid invoices.
                  </TableCell>
                </TableRow>
              ) : (
                data!.receivables.items.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono text-xs font-medium">
                      {inv.invoiceNumber || 'DRAFT'}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium">{inv.patientName}</div>
                      <div className="text-[10px] text-muted-foreground">{inv.patientNumber}</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px]">{inv.status}</Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right text-xs tabular-nums">
                      {formatAmount(inv.invoiceTotal)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right text-xs tabular-nums">
                      {formatAmount(inv.paidNet)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right text-xs font-semibold text-emerald-600 tabular-nums">
                      {formatAmount(inv.balance)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        to={`/billing/invoices/${inv.id}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        Open
                        <ArrowUpRight className="size-3" />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        ) : tab === 'SUPPLIERS' ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead className="text-[11px]">GRN #</TableHead>
                <TableHead className="text-[11px]">SUPPLIER</TableHead>
                <TableHead className="text-[11px]">DATE</TableHead>
                <TableHead className="text-right text-[11px]">TOTAL (LKR)</TableHead>
                <TableHead className="text-right text-[11px]">PAID (LKR)</TableHead>
                <TableHead className="text-right text-[11px]">BALANCE (LKR)</TableHead>
                <TableHead className="text-right text-[11px]">ACTION</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.payables.suppliers.items ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                    No outstanding supplier GRNs.
                  </TableCell>
                </TableRow>
              ) : (
                data!.payables.suppliers.items.map((g) => (
                  <TableRow key={g.id}>
                    <TableCell className="font-mono text-xs font-medium">{g.grnNumber}</TableCell>
                    <TableCell className="text-xs font-medium">{g.supplierName}</TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {g.createdAt.slice(0, 10)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right text-xs tabular-nums">
                      {formatAmount(g.totalAmount)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right text-xs tabular-nums">
                      {formatAmount(g.paidAmount)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right text-xs font-semibold text-rose-600 tabular-nums">
                      {formatAmount(g.balance)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        to={`/suppliers/${g.supplierId}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        Settle
                        <ArrowUpRight className="size-3" />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        ) : tab === 'DOCTORS' ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead className="text-[11px]">DOCTOR</TableHead>
                <TableHead className="text-[11px]">SPECIALIZATION</TableHead>
                <TableHead className="text-right text-[11px]">EARNED (LKR)</TableHead>
                <TableHead className="text-right text-[11px]">PAID (LKR)</TableHead>
                <TableHead className="text-right text-[11px]">OUTSTANDING (LKR)</TableHead>
                <TableHead className="text-right text-[11px]">ACTION</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.payables.doctors.items ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                    All doctor fees are settled.
                  </TableCell>
                </TableRow>
              ) : (
                data!.payables.doctors.items.map((d) => (
                  <TableRow key={d.doctorId}>
                    <TableCell className="text-xs font-medium">
                      <Link
                        to={`/doctors/${d.doctorId}?tab=payouts`}
                        className="text-foreground hover:text-primary hover:underline"
                      >
                        {d.doctorName}
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {d.specialization || '—'}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right text-xs tabular-nums">
                      {formatAmount(d.earnedFee)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right text-xs tabular-nums">
                      {formatAmount(d.paidAmount)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right text-xs font-semibold text-rose-600 tabular-nums">
                      {formatAmount(d.balance)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        className="cursor-pointer gap-1"
                        onClick={() =>
                          setPayoutTarget({
                            doctorId: d.doctorId,
                            doctorName: d.doctorName,
                            balance: d.balance,
                          })
                        }
                      >
                        <Wallet className="size-3" />
                        Payout
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead className="text-[11px]">DATE</TableHead>
                <TableHead className="text-[11px]">TITLE</TableHead>
                <TableHead className="text-[11px]">TYPE</TableHead>
                <TableHead className="text-[11px]">VENDOR</TableHead>
                <TableHead className="text-[11px]">REF #</TableHead>
                <TableHead className="text-right text-[11px]">AMOUNT (LKR)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.payables.labExpenses.items ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                    No pending lab expenses.
                  </TableCell>
                </TableRow>
              ) : (
                data!.payables.labExpenses.items.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="text-xs tabular-nums">{l.expenseDate}</TableCell>
                    <TableCell className="text-xs font-medium">{l.title}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px]">{l.expenseType}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {l.vendorName || '—'}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{l.invoiceRefNo || '—'}</TableCell>
                    <TableCell className="whitespace-nowrap text-right text-xs font-semibold text-rose-600 tabular-nums">
                      {formatAmount(l.amount)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}
      </div>

      <DoctorPayoutDialog
        open={Boolean(payoutTarget)}
        onOpenChange={(open) => {
          if (!open) setPayoutTarget(null);
        }}
        doctorId={payoutTarget?.doctorId ?? null}
        doctorName={payoutTarget?.doctorName ?? '—'}
        periodFrom=""
        periodTo=""
        defaultAmount={payoutTarget ? payoutTarget.balance.toFixed(2) : '0.00'}
        onPaid={() => {
          void invalidateAllFinance();
          setPayoutTarget(null);
        }}
      />
    </div>
  );
}
