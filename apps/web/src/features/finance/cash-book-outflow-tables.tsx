import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  formatAmount,
  formatLkr,
  type CashBookBankOutflowItem,
  type CashBookOutflowItem,
} from '@/features/finance/finance-api';

function formatCategory(cat: string): string {
  return cat
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const COL = {
  no: 'w-[18%]',
  ref: 'w-[16%]',
  party: 'w-[20%]',
  details: 'w-[32%]',
  amount: 'w-[14%] text-right',
} as const;

type Props = {
  cashOutflows: CashBookOutflowItem[];
  cashOutflowsTotal: number;
  bankOutflows: CashBookBankOutflowItem[];
  bankOutflowsTotal: number;
};

export function CashBookOutflowTables({
  cashOutflows,
  cashOutflowsTotal,
  bankOutflows,
  bankOutflowsTotal,
}: Props) {
  return (
    <div className="space-y-4">
      {/* Cash Outflows (Drawer DEBITs) */}
      <Card className="overflow-hidden border-l-4 border-l-rose-500">
        <CardHeader className="bg-rose-50/70 pb-2.5 pt-3.5 dark:bg-rose-950/25">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-rose-800 dark:text-rose-300">
            <span className="size-2 rounded-full bg-rose-500" />
            Cash Outflows (From Cash Drawer)
          </CardTitle>
          <CardDescription className="text-xs">
            Supplier payments, doctor payouts, expenses, and refunds paid in cash. Deducted from expected cash in till.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table className="table-fixed min-w-[760px]">
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead className={`${COL.no} text-[11px]`}>REFERENCE</TableHead>
                  <TableHead className={`${COL.ref} text-[11px]`}>CATEGORY</TableHead>
                  <TableHead className={`${COL.party} text-[11px]`}>PARTY</TableHead>
                  <TableHead className={`${COL.details} text-[11px]`}>DESCRIPTION</TableHead>
                  <TableHead className={`${COL.amount} text-[11px]`}>AMOUNT (LKR)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cashOutflows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6 text-center text-xs text-muted-foreground">
                      No cash drawer outflows for this date.
                    </TableCell>
                  </TableRow>
                ) : (
                  cashOutflows.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="whitespace-nowrap font-mono text-xs font-medium">
                        {o.referenceNo}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge variant="outline" className="text-[10px]">
                          {formatCategory(o.txCategory)}
                        </Badge>
                      </TableCell>
                      <TableCell className="truncate text-xs font-medium">{o.partyName || '—'}</TableCell>
                      <TableCell className="truncate text-xs text-muted-foreground" title={o.description}>
                        {o.description}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right text-xs font-medium tabular-nums text-rose-700 dark:text-rose-400">
                        {formatAmount(o.amount)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div className="border-t border-rose-200/70 bg-rose-50/40 px-4 py-2 text-right text-xs font-semibold tabular-nums text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/20 dark:text-rose-300">
            Total: {formatLkr(cashOutflowsTotal)}
          </div>
        </CardContent>
      </Card>

      {/* Bank & Cleared Outgoing Cheque Outflows (Informational only) */}
      <Card className="overflow-hidden border-l-4 border-l-orange-500">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 bg-orange-50/70 pb-2.5 pt-3.5 dark:bg-orange-950/25">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-orange-800 dark:text-orange-300">
              <span className="size-2 rounded-full bg-orange-500" />
              Bank &amp; Cleared Cheque Outflows
            </CardTitle>
            <CardDescription className="text-xs">
              Supplier/doctor bank transfers and cleared outgoing cheques. Shown for visibility — does not affect cash drawer count.
            </CardDescription>
          </div>
          <Button asChild variant="outline" size="sm" className="h-7 text-xs">
            <Link to="/finance/ledger">Open Money Ledger</Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table className="table-fixed min-w-[760px]">
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead className={`${COL.no} text-[11px]`}>REFERENCE</TableHead>
                  <TableHead className={`${COL.ref} text-[11px]`}>CATEGORY</TableHead>
                  <TableHead className={`${COL.party} text-[11px]`}>PARTY</TableHead>
                  <TableHead className={`${COL.details} text-[11px]`}>BANK ACCOUNT / DETAILS</TableHead>
                  <TableHead className={`${COL.amount} text-[11px]`}>AMOUNT (LKR)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bankOutflows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6 text-center text-xs text-muted-foreground">
                      No bank outflows for this date.
                    </TableCell>
                  </TableRow>
                ) : (
                  bankOutflows.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="whitespace-nowrap font-mono text-xs font-medium">
                        {o.referenceNo}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge variant="outline" className="text-[10px]">
                          {formatCategory(o.txCategory)}
                        </Badge>
                      </TableCell>
                      <TableCell className="truncate text-xs font-medium">{o.partyName || '—'}</TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{o.accountName || o.bankName || '—'}</div>
                        <div className="truncate text-[11px] text-muted-foreground" title={o.description}>
                          {o.description}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right text-xs font-medium tabular-nums text-orange-700 dark:text-orange-400">
                        {formatAmount(o.amount)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div className="border-t border-orange-200/70 bg-orange-50/40 px-4 py-2 text-right text-xs font-semibold tabular-nums text-orange-800 dark:border-orange-900/50 dark:bg-orange-950/20 dark:text-orange-300">
            Total: {formatLkr(bankOutflowsTotal)}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
