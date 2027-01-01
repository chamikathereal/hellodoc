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
  type CashBookBill,
  type CashBookCardOrBankBill,
  type CashBookChequeBill,
} from '@/features/finance/finance-api';

function chequeStatusBadge(status: CashBookChequeBill['status']) {
  switch (status) {
    case 'CLEARED':
      return (
        <Badge variant="outline" className="border-emerald-500/40 text-[10px] text-emerald-700 dark:text-emerald-400">
          Cleared
        </Badge>
      );
    case 'DEPOSITED':
      return (
        <Badge variant="outline" className="border-blue-500/40 text-[10px] text-blue-700 dark:text-blue-400">
          Deposited
        </Badge>
      );
    case 'BOUNCED':
      return (
        <Badge variant="outline" className="border-rose-500/40 text-[10px] text-rose-700 dark:text-rose-400">
          Bounced
        </Badge>
      );
    default:
      return (
        <Badge variant="outline" className="border-amber-500/40 text-[10px] text-amber-700 dark:text-amber-400">
          In Hand
        </Badge>
      );
  }
}

type Props = {
  cashBills: CashBookBill[];
  cardBills: CashBookCardOrBankBill[];
  bankBills: CashBookCardOrBankBill[];
  chequeBills: CashBookChequeBill[];
  chequeSummary: {
    received: number;
    clearedAsCash: number;
    clearedToBank: number;
    pendingClearance: number;
  };
};

// Shared fixed column widths so Cash, Card, Bank & Cheque tables align vertically.
const COL = {
  no: 'w-[18%]',
  ref: 'w-[14%]',
  party: 'w-[22%]',
  details: 'w-[32%]',
  amount: 'w-[14%] text-right',
} as const;

export function CashBookBillTables({
  cashBills,
  cardBills,
  bankBills,
  chequeBills,
  chequeSummary,
}: Props) {
  const cashTotal = cashBills.reduce((s, r) => s + r.amount, 0);
  const cardTotal = cardBills.reduce((s, r) => s + r.amount, 0);
  const bankTotal = bankBills.reduce((s, r) => s + r.amount, 0);

  return (
    <div className="space-y-4">
      {/* Cash Bills */}
      <Card className="overflow-hidden border-l-4 border-l-emerald-500">
        <CardHeader className="bg-emerald-50/70 pb-2.5 pt-3.5 dark:bg-emerald-950/25">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-emerald-800 dark:text-emerald-300">
            <span className="size-2 rounded-full bg-emerald-500" />
            Cash Bills
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table className="table-fixed min-w-[760px]">
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead className={`${COL.no} text-[11px]`}>BILL / INVOICE NO</TableHead>
                  <TableHead className={`${COL.ref} text-[11px]`}>PATIENT REF</TableHead>
                  <TableHead className={`${COL.party} text-[11px]`}>PATIENT NAME</TableHead>
                  <TableHead className={`${COL.details} text-[11px]`}>TYPE / RECEIPT</TableHead>
                  <TableHead className={`${COL.amount} text-[11px]`}>AMOUNT (LKR)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cashBills.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6 text-center text-xs text-muted-foreground">
                      No cash bills for this date.
                    </TableCell>
                  </TableRow>
                ) : (
                  cashBills.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        <Link
                          to={`/billing/invoices/${b.invoiceId}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {b.invoiceNumber}
                        </Link>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {b.patientRef}
                      </TableCell>
                      <TableCell className="truncate text-xs font-medium">{b.patientName}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <span>{b.receiptNumber}</span>
                        {b.invoiceType ? (
                          <Badge variant="outline" className="ml-2 text-[10px]">
                            {b.invoiceType}
                          </Badge>
                        ) : null}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right text-xs font-medium tabular-nums">
                        {formatAmount(b.amount)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div className="border-t border-emerald-200/70 bg-emerald-50/40 px-4 py-2 text-right text-xs font-semibold tabular-nums text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-300">
            Total: {formatLkr(cashTotal)}
          </div>
        </CardContent>
      </Card>

      {/* Card Bills */}
      <Card className="overflow-hidden border-l-4 border-l-blue-500">
        <CardHeader className="bg-blue-50/70 pb-2.5 pt-3.5 dark:bg-blue-950/25">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-blue-800 dark:text-blue-300">
            <span className="size-2 rounded-full bg-blue-500" />
            Card Bills
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table className="table-fixed min-w-[760px]">
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead className={`${COL.no} text-[11px]`}>BILL / INVOICE NO</TableHead>
                  <TableHead className={`${COL.ref} text-[11px]`}>PATIENT REF</TableHead>
                  <TableHead className={`${COL.party} text-[11px]`}>PATIENT NAME</TableHead>
                  <TableHead className="w-[12%] text-[11px]">CARD TYPE</TableHead>
                  <TableHead className="w-[20%] text-[11px]">BANK ACCOUNT / REF</TableHead>
                  <TableHead className={`${COL.amount} text-[11px]`}>AMOUNT (LKR)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cardBills.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-6 text-center text-xs text-muted-foreground">
                      No card bills for this date.
                    </TableCell>
                  </TableRow>
                ) : (
                  cardBills.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        <Link
                          to={`/billing/invoices/${b.invoiceId}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {b.invoiceNumber}
                        </Link>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {b.patientRef}
                      </TableCell>
                      <TableCell className="truncate text-xs font-medium">{b.patientName}</TableCell>
                      <TableCell className="text-xs">
                        <Badge variant="outline" className="text-[10px]">
                          {b.cardType && b.cardType !== 'OTHER' ? b.cardType : 'CARD'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{b.accountName || b.bankName || '—'}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {[b.accountNumber, b.externalReference].filter(Boolean).join(' · ')}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right text-xs font-medium tabular-nums">
                        {formatAmount(b.amount)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div className="border-t border-blue-200/70 bg-blue-50/40 px-4 py-2 text-right text-xs font-semibold tabular-nums text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/20 dark:text-blue-300">
            Total: {formatLkr(cardTotal)}
          </div>
        </CardContent>
      </Card>

      {/* Bank Bills */}
      <Card className="overflow-hidden border-l-4 border-l-indigo-500">
        <CardHeader className="bg-indigo-50/70 pb-2.5 pt-3.5 dark:bg-indigo-950/25">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-indigo-800 dark:text-indigo-300">
            <span className="size-2 rounded-full bg-indigo-500" />
            Bank Bills
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table className="table-fixed min-w-[760px]">
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead className={`${COL.no} text-[11px]`}>BILL / INVOICE NO</TableHead>
                  <TableHead className={`${COL.ref} text-[11px]`}>PATIENT REF</TableHead>
                  <TableHead className={`${COL.party} text-[11px]`}>PATIENT NAME</TableHead>
                  <TableHead className={`${COL.details} text-[11px]`}>BANK ACCOUNT</TableHead>
                  <TableHead className={`${COL.amount} text-[11px]`}>AMOUNT (LKR)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bankBills.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6 text-center text-xs text-muted-foreground">
                      No bank transfer bills for this date.
                    </TableCell>
                  </TableRow>
                ) : (
                  bankBills.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        <Link
                          to={`/billing/invoices/${b.invoiceId}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {b.invoiceNumber}
                        </Link>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {b.patientRef}
                      </TableCell>
                      <TableCell className="truncate text-xs font-medium">{b.patientName}</TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{b.accountName || b.bankName || '—'}</div>
                        {b.accountNumber ? (
                          <div className="text-[11px] text-muted-foreground">{b.accountNumber}</div>
                        ) : null}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right text-xs font-medium tabular-nums">
                        {formatAmount(b.amount)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div className="border-t border-indigo-200/70 bg-indigo-50/40 px-4 py-2 text-right text-xs font-semibold tabular-nums text-indigo-800 dark:border-indigo-900/50 dark:bg-indigo-950/20 dark:text-indigo-300">
            Total: {formatLkr(bankTotal)}
          </div>
        </CardContent>
      </Card>

      {/* Cheque Bills */}
      <Card className="overflow-hidden border-l-4 border-l-amber-500">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 bg-amber-50/70 pb-2.5 pt-3.5 dark:bg-amber-950/25">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-amber-800 dark:text-amber-300">
              <span className="size-2 rounded-full bg-amber-500" />
              Cheque Bills
            </CardTitle>
            <CardDescription className="text-xs">
              A cheque is a sale on the day it is received. It becomes cash or bank money on the day it clears.
            </CardDescription>
          </div>
          <Button asChild variant="outline" size="sm" className="h-7 text-xs">
            <Link to="/finance/cheques">Manage Cheques</Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table className="table-fixed min-w-[760px]">
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead className={`${COL.no} text-[11px]`}>CHEQUE NO</TableHead>
                  <TableHead className={`${COL.ref} text-[11px]`}>CHEQUE DATE</TableHead>
                  <TableHead className={`${COL.party} text-[11px]`}>PARTY</TableHead>
                  <TableHead className={`${COL.details} text-[11px]`}>BANK / STATUS</TableHead>
                  <TableHead className={`${COL.amount} text-[11px]`}>AMOUNT (LKR)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {chequeBills.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6 text-center text-xs text-muted-foreground">
                      No cheques received, cleared, or bounced on this date.
                    </TableCell>
                  </TableRow>
                ) : (
                  chequeBills.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="whitespace-nowrap text-xs font-medium">
                        {c.chequeNumber}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {c.payableDate}
                      </TableCell>
                      <TableCell className="truncate text-xs font-medium">{c.partyName}</TableCell>
                      <TableCell className="text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-muted-foreground">{c.bankName}</span>
                          {chequeStatusBadge(c.status)}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right text-xs font-medium tabular-nums">
                        {formatAmount(c.amount)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-4 border-t border-amber-200/70 bg-amber-50/40 px-4 py-2 text-xs tabular-nums dark:border-amber-900/50 dark:bg-amber-950/20">
            <span className="text-muted-foreground">
              Received: <strong className="text-foreground">{formatLkr(chequeSummary.received)}</strong>
            </span>
            <span className="text-muted-foreground">
              Cleared as cash: <strong className="text-foreground">{formatLkr(chequeSummary.clearedAsCash)}</strong>
            </span>
            <span className="text-muted-foreground">
              Cleared to bank: <strong className="text-foreground">{formatLkr(chequeSummary.clearedToBank)}</strong>
            </span>
            <span className="font-semibold text-amber-700 dark:text-amber-400">
              Pending clearance: {formatLkr(chequeSummary.pendingClearance)}
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
