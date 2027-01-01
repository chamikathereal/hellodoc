import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronsUpDown, Info, Loader2, Plus, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { api, ApiError } from '@/lib/api';
import { useClinicAuth } from '@/lib/auth';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { BankLogo, BankSelect } from '@/features/finance/bank-select';
import { FinanceAccountSelect } from '@/features/finance/finance-account-select';
import {
  bounceCheque,
  clearCheque,
  createCheque,
  depositCheque,
  formatAmount,
  formatLkr,
  formatLkrCompact,
  todayStr,
  useCheques,
  useFinanceAccounts,
  useInvalidateAllFinance,
  type ChequeDirection,
  type ChequeItem,
  type ChequeStatus,
  type ChequeType,
} from '@/features/finance/finance-api';

type TabId = 'ALL' | 'INCOMING' | 'IN_HAND' | 'OUTGOING';

const BOUNCE_REASONS = [
  'Insufficient Funds (Refer to Drawer)',
  'Signature Mismatch',
  'Stale / Expired Cheque',
  'Post-Dated Cheque (Presented Early)',
  'Amount in Words & Figures Differ',
  'Payment Stopped by Drawer',
  'Account Closed',
  'Alteration / Overwriting Not Authenticated',
  'Incomplete / Missing Details',
  'Other',
] as const;

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'ALL', label: 'All Cheques' },
  { id: 'INCOMING', label: 'Incoming Cheques' },
  { id: 'IN_HAND', label: 'Cheques in Hand' },
  { id: 'OUTGOING', label: 'Outgoing Cheques' },
];

function statusBadgeVariant(status: ChequeStatus): 'default' | 'secondary' | 'outline' | 'destructive' {
  switch (status) {
    case 'CLEARED':
      return 'default';
    case 'BOUNCED':
      return 'destructive';
    case 'DEPOSITED':
      return 'secondary';
    case 'IN_HAND':
    default:
      return 'outline';
  }
}

type PartyOption = {
  id: string;
  label: string;
  sublabel?: string;
};

type SupplierOptionRow = {
  id: string;
  name: string;
  contactPhone?: string | null;
  phone?: string | null;
};

type DoctorOptionRow = {
  id: string;
  displayName: string;
  specializationName?: string | null;
  specialization?: string | null;
};

function SearchablePartySelect({
  options,
  valueId,
  valueLabel,
  placeholder,
  loading,
  onSelect,
}: {
  options: PartyOption[];
  valueId: string;
  valueLabel: string;
  placeholder: string;
  loading?: boolean;
  onSelect: (option: PartyOption) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel ? o.sublabel.toLowerCase().includes(q) : false),
    );
  }, [options, query]);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery('');
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="h-9 w-full justify-between px-3 font-normal"
        >
          <span className={cn('truncate text-sm', !valueLabel && 'text-muted-foreground')}>
            {valueLabel || placeholder}
          </span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <div className="border-b p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-2 size-3.5 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search…"
              className="h-8 pl-7 text-xs"
            />
          </div>
        </div>
        <div className="max-h-56 overflow-y-auto p-1">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              Loading…
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No matches found.</p>
          ) : (
            filtered.map((opt) => {
              const selected = opt.id === valueId;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onSelect(opt);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs hover:bg-muted',
                    selected && 'bg-muted font-medium',
                  )}
                >
                  <Check
                    className={cn('size-3.5 shrink-0', selected ? 'opacity-100' : 'opacity-0')}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{opt.label}</div>
                    {opt.sublabel ? (
                      <div className="truncate text-[10px] text-muted-foreground">
                        {opt.sublabel}
                      </div>
                    ) : null}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function FinanceChequesPage() {
  const { user } = useClinicAuth();
  const isManager = user?.role === 'clinic_manager';
  const invalidateAll = useInvalidateAllFinance();
  const { data: accountsData } = useFinanceAccounts();
  const bankAccounts = (accountsData?.items ?? []).filter(
    (a) => a.active && a.accountType === 'BANK',
  );

  const [tab, setTab] = useState<TabId>('ALL');
  const [search, setSearch] = useState('');

  const { data, isLoading } = useCheques({
    direction: tab === 'INCOMING' ? 'INCOMING' : tab === 'OUTGOING' ? 'OUTGOING' : undefined,
    status: tab === 'IN_HAND' ? 'IN_HAND' : undefined,
    search: search.trim() || undefined,
  });

  // Record cheque dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [chequeNumber, setChequeNumber] = useState('');
  const [direction, setDirection] = useState<ChequeDirection>('OUTGOING');
  const [partyType, setPartyType] = useState<'SUPPLIER' | 'DOCTOR' | 'OTHER'>('SUPPLIER');
  const [partyId, setPartyId] = useState('');
  const [partyName, setPartyName] = useState('');
  const [bankName, setBankName] = useState('');
  const [payableDate, setPayableDate] = useState(todayStr());
  const [chequeType, setChequeType] = useState<ChequeType>('CROSSED');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const { data: suppliersData, isLoading: loadingSuppliers } = useQuery({
    queryKey: ['finance-cheques-suppliers'],
    queryFn: () =>
      api<{ items: SupplierOptionRow[] }>('/clinic/inventory/suppliers?activeOnly=true', {
        toast: false,
      }),
    enabled: createOpen && partyType === 'SUPPLIER',
  });

  const { data: doctorsData, isLoading: loadingDoctors } = useQuery({
    queryKey: ['finance-cheques-doctors'],
    queryFn: () =>
      api<{ items: DoctorOptionRow[] }>('/clinic/doctors?status=ACTIVE&limit=200', {
        toast: false,
      }),
    enabled: createOpen && partyType === 'DOCTOR',
  });

  const supplierOptions: PartyOption[] = useMemo(
    () =>
      (suppliersData?.items ?? []).map((s) => ({
        id: s.id,
        label: s.name,
        sublabel: s.contactPhone || s.phone || undefined,
      })),
    [suppliersData],
  );

  const doctorOptions: PartyOption[] = useMemo(
    () =>
      (doctorsData?.items ?? []).map((d) => ({
        id: d.id,
        label: d.displayName,
        sublabel: d.specializationName || d.specialization || undefined,
      })),
    [doctorsData],
  );

  // Action dialog (deposit / clear / bounce)
  const [action, setAction] = useState<{
    type: 'deposit' | 'clear' | 'bounce';
    cheque: ChequeItem;
  } | null>(null);
  const [actionBankId, setActionBankId] = useState('');
  const [actionNote, setActionNote] = useState('');
  const [bounceReasonChoice, setBounceReasonChoice] = useState('');
  const [acting, setActing] = useState(false);

  async function handleCreate() {
    const amt = Number(amount);
    if (!chequeNumber.trim() || !partyName.trim() || !bankName.trim()) {
      notify.error('Cheque number, party name, and bank name are required');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      notify.error('Enter a valid cheque amount greater than 0');
      return;
    }
    setSaving(true);
    try {
      await createCheque({
        chequeNumber: chequeNumber.trim(),
        direction,
        partyType,
        partyId: partyType === 'OTHER' ? undefined : partyId || undefined,
        partyName: partyName.trim(),
        bankName: bankName.trim(),
        payableDate,
        chequeType,
        amount: amt,
        notes: notes.trim() || undefined,
      });
      await invalidateAll();
      notify.success('Cheque recorded as In Hand');
      setCreateOpen(false);
      setChequeNumber('');
      setPartyId('');
      setPartyName('');
      setBankName('');
      setChequeType('CROSSED');
      setAmount('');
      setNotes('');
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Unable to record cheque');
    } finally {
      setSaving(false);
    }
  }

  async function handleAction() {
    if (!action) return;
    setActing(true);
    try {
      if (action.type === 'deposit') {
        if (!actionBankId) {
          notify.error('Select a bank account');
          setActing(false);
          return;
        }
        await depositCheque(action.cheque.id, {
          accountId: actionBankId,
          notes: actionNote.trim() || undefined,
        });
        notify.success(`Cheque #${action.cheque.chequeNumber} marked Deposited`);
      } else if (action.type === 'clear') {
        await clearCheque(action.cheque.id, {
          accountId: actionBankId || action.cheque.accountId || undefined,
          notes: actionNote.trim() || undefined,
        });
        notify.success(`Cheque #${action.cheque.chequeNumber} cleared — bank balance updated`);
      } else {
        const finalReason =
          bounceReasonChoice === 'Other'
            ? actionNote.trim()
            : bounceReasonChoice.trim();
        await bounceCheque(action.cheque.id, {
          reason: finalReason || undefined,
        });
        notify.success(`Cheque #${action.cheque.chequeNumber} marked Bounced`);
      }
      await invalidateAll();
      setAction(null);
      setActionNote('');
      setBounceReasonChoice('');
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Action failed');
    } finally {
      setActing(false);
    }
  }

  const summary = data?.summary;
  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Cheques</h1>
          <p className="text-sm text-muted-foreground">
            Manage incoming and outgoing cheques across In Hand, Deposited, Cleared, and Bounced stages.
          </p>
        </div>
        <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="mr-1.5 size-3.5" />
          Record Cheque
        </Button>
      </div>

      {/* Info Banner */}
      <div className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-200">
        <Info className="size-4 shrink-0" />
        <span>
          <strong>Bank balance updates when cleared.</strong> Cheques in <em>In Hand</em> or <em>Deposited</em> status do not affect Cash or Bank balances until marked <em>Cleared</em>.
        </span>
      </div>

      {/* Hero Summary + 4 Mini Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="bg-slate-900 text-white lg:col-span-1">
          <CardHeader className="pb-1">
            <CardTitle className="text-[11px] font-medium uppercase tracking-wide text-slate-300">
              Incoming Cheque Value
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-bold tabular-nums" title={formatLkr(summary?.totalIncomingValue ?? 0)}>
            {formatLkrCompact(summary?.totalIncomingValue ?? 0)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              In Hand ({summary?.inHandCount ?? 0})
            </CardTitle>
          </CardHeader>
          <CardContent className="text-lg font-bold tabular-nums" title={formatLkr(summary?.inHandAmount ?? 0)}>
            {formatLkrCompact(summary?.inHandAmount ?? 0)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-sky-600">
              Deposited ({summary?.depositedCount ?? 0})
            </CardTitle>
          </CardHeader>
          <CardContent className="text-lg font-bold text-sky-600 tabular-nums" title={formatLkr(summary?.depositedAmount ?? 0)}>
            {formatLkrCompact(summary?.depositedAmount ?? 0)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-emerald-600">Cleared</CardTitle>
          </CardHeader>
          <CardContent className="text-lg font-bold text-emerald-600 tabular-nums">
            {summary?.clearedCount ?? 0}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-rose-600">Bounced</CardTitle>
          </CardHeader>
          <CardContent className="text-lg font-bold text-rose-600 tabular-nums">
            {summary?.bouncedCount ?? 0}
          </CardContent>
        </Card>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <Button
              key={t.id}
              type="button"
              size="sm"
              variant={tab === t.id ? 'default' : 'outline'}
              className="h-8 rounded-full px-3 text-xs"
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </Button>
          ))}
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input
            placeholder="Search cheque no, party, bank…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pl-8"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead className="text-[11px]">CHEQUE</TableHead>
              <TableHead className="text-[11px]">PARTY</TableHead>
              <TableHead className="text-[11px]">BANK</TableHead>
              <TableHead className="text-[11px]">CHEQUE DATE</TableHead>
              <TableHead className="text-right text-[11px]">AMOUNT (LKR)</TableHead>
              <TableHead className="text-[11px]">STATUS</TableHead>
              <TableHead className="text-right text-[11px]">ACTIONS</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                  <Loader2 className="mr-2 inline size-4 animate-spin" />
                  Loading cheques…
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                  No cheques found.
                </TableCell>
              </TableRow>
            ) : (
              items.map((chq) => {
                const isPostDated = chq.payableDate > todayStr();
                const isOpenCheque = chq.chequeType === 'OPEN';
                const lockTitle = isPostDated
                  ? `Post-dated cheque: available on ${chq.payableDate}`
                  : undefined;

                return (
                  <TableRow key={chq.id}>
                    <TableCell className="text-xs">
                      <div className="font-mono font-semibold text-foreground">{chq.chequeNumber}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <span
                          className={cn(
                            'rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide',
                            isOpenCheque
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                              : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
                          )}
                          title={
                            isOpenCheque
                              ? 'Open cheque (can encash directly)'
                              : 'Crossed cheque (A/C payee — bank deposit required)'
                          }
                        >
                          {isOpenCheque ? 'Open' : 'Crossed'}
                        </span>
                        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                          {chq.direction}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium text-foreground">{chq.partyName}</div>
                      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        {chq.partyType}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="flex items-center gap-2">
                        <BankLogo
                          bankName={chq.bankName}
                          className="size-5 rounded-sm p-0"
                          iconClassName="size-3.5"
                        />
                        <span className="font-medium text-foreground">{chq.bankName}</span>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      <div className="font-medium tabular-nums text-foreground">
                        {chq.payableDate}
                      </div>
                      {isPostDated && (chq.status === 'IN_HAND' || chq.status === 'DEPOSITED') ? (
                        <div className="mt-0.5 text-[10px] font-medium text-[#2563EB] dark:text-sky-400">
                          Post-dated
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right text-xs font-semibold tabular-nums text-foreground">
                      {formatAmount(chq.amount)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusBadgeVariant(chq.status)} className="text-[10px]">
                        {chq.status.replace('_', ' ')}
                      </Badge>
                      {chq.accountName ? (
                        <div className="mt-1 text-[10px] text-muted-foreground">
                          {chq.accountName}
                        </div>
                      ) : null}
                      {chq.status === 'BOUNCED' && chq.notes ? (
                        <div
                          className="mt-0.5 max-w-[180px] truncate text-[10px] text-muted-foreground"
                          title={chq.notes}
                        >
                          {chq.notes}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1">
                        {chq.status === 'IN_HAND' && chq.direction === 'INCOMING' ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPostDated}
                            title={lockTitle}
                            className="h-7 px-2 text-xs"
                            onClick={() => {
                              setActionBankId(chq.accountId || bankAccounts[0]?.id || '');
                              setAction({ type: 'deposit', cheque: chq });
                            }}
                          >
                            Deposit
                          </Button>
                        ) : null}
                        {chq.status === 'IN_HAND' || chq.status === 'DEPOSITED' ? (
                          <Button
                            type="button"
                            size="sm"
                            disabled={isPostDated}
                            title={lockTitle}
                            className="h-7 px-2 text-xs"
                            onClick={() => {
                              setActionBankId(chq.accountId || bankAccounts[0]?.id || '');
                              setAction({ type: 'clear', cheque: chq });
                            }}
                          >
                            Clear
                          </Button>
                        ) : null}
                        {isManager && chq.status !== 'BOUNCED' ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isPostDated && chq.status !== 'CLEARED'}
                            title={chq.status !== 'CLEARED' ? lockTitle : undefined}
                            className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                            onClick={() => {
                              setBounceReasonChoice('');
                              setActionNote('');
                              setAction({ type: 'bounce', cheque: chq });
                            }}
                          >
                            Bounce
                          </Button>
                        ) : null}
                      </div>
                      {isPostDated && (chq.status === 'IN_HAND' || chq.status === 'DEPOSITED') ? (
                        <div className="mt-1 text-[10px] text-muted-foreground">
                          Unlocks {chq.payableDate}
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Record Cheque Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record Cheque</DialogTitle>
            <DialogDescription>
              Recorded cheques start in <strong>In Hand</strong> status. Bank balance only updates when cleared.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="cq-no">Cheque Number</Label>
                <Input
                  id="cq-no"
                  value={chequeNumber}
                  onChange={(e) => setChequeNumber(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="cq-dir">Direction</Label>
                <select
                  id="cq-dir"
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as ChequeDirection)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="INCOMING">Incoming</option>
                  <option value="OUTGOING">Outgoing</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="cq-ptype">Party Type</Label>
                <select
                  id="cq-ptype"
                  value={partyType}
                  onChange={(e) => {
                    const nextType = e.target.value as 'SUPPLIER' | 'DOCTOR' | 'OTHER';
                    setPartyType(nextType);
                    setPartyId('');
                    setPartyName('');
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="SUPPLIER">Supplier</option>
                  <option value="DOCTOR">Doctor</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="cq-pname">
                  {partyType === 'SUPPLIER'
                    ? 'Supplier'
                    : partyType === 'DOCTOR'
                      ? 'Doctor'
                      : 'Party Name'}
                </Label>
                {partyType === 'SUPPLIER' ? (
                  <SearchablePartySelect
                    options={supplierOptions}
                    valueId={partyId}
                    valueLabel={partyName}
                    placeholder="Select supplier…"
                    loading={loadingSuppliers}
                    onSelect={(opt) => {
                      setPartyId(opt.id);
                      setPartyName(opt.label);
                    }}
                  />
                ) : partyType === 'DOCTOR' ? (
                  <SearchablePartySelect
                    options={doctorOptions}
                    valueId={partyId}
                    valueLabel={partyName}
                    placeholder="Select doctor…"
                    loading={loadingDoctors}
                    onSelect={(opt) => {
                      setPartyId(opt.id);
                      setPartyName(opt.label);
                    }}
                  />
                ) : (
                  <Input
                    id="cq-pname"
                    placeholder="Enter party name"
                    value={partyName}
                    onChange={(e) => {
                      setPartyId('');
                      setPartyName(e.target.value);
                    }}
                  />
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="cq-bank">Drawer&apos;s Bank</Label>
                <BankSelect
                  id="cq-bank"
                  value={bankName}
                  onValueChange={setBankName}
                  placeholder="Select drawer's bank"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="cq-type">Cheque Type</Label>
                <select
                  id="cq-type"
                  value={chequeType}
                  onChange={(e) => setChequeType(e.target.value as ChequeType)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="CROSSED">Crossed (A/C payee)</option>
                  <option value="OPEN">Open (can encash)</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="cq-date">Cheque Date</Label>
                <Input
                  id="cq-date"
                  type="date"
                  value={payableDate}
                  onChange={(e) => setPayableDate(e.target.value)}
                />
                {payableDate > todayStr() ? (
                  <p className="text-[11px] font-medium text-[#2563EB] dark:text-sky-400">
                    Post-dated cheque · cannot be cleared before {payableDate}.
                  </p>
                ) : null}
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="cq-amt">Amount (LKR)</Label>
                <Input
                  id="cq-amt"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cq-notes">Notes (Optional)</Label>
              <Input
                id="cq-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={saving} onClick={() => void handleCreate()}>
              {saving ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
              Save Cheque
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Action Dialog (Deposit / Clear / Bounce) */}
      <Dialog open={Boolean(action)} onOpenChange={(o) => !o && !acting && setAction(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="capitalize">
              {action?.type === 'deposit'
                ? 'Deposit Cheque'
                : action?.type === 'clear'
                  ? 'Clear Cheque to Bank'
                  : 'Mark Cheque Bounced'}
            </DialogTitle>
            <DialogDescription>
              Cheque #{action?.cheque.chequeNumber} · {formatLkr(action?.cheque.amount ?? 0)}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            {action?.type === 'deposit' || action?.type === 'clear' ? (
              <div className="grid gap-1.5">
                <Label htmlFor="act-bank">Bank Account</Label>
                <FinanceAccountSelect
                  id="act-bank"
                  method="BANK_TRANSFER"
                  accountType="BANK"
                  value={actionBankId}
                  onChange={setActionBankId}
                  flow={action.cheque.direction === 'OUTGOING' ? 'OUT' : 'IN'}
                  requiredAmount={
                    action.type === 'clear' && action.cheque.direction === 'OUTGOING'
                      ? action.cheque.amount
                      : undefined
                  }
                  placeholder="Select bank account"
                />
              </div>
            ) : null}
            {action?.type === 'bounce' ? (
              <>
                <div className="grid gap-1.5">
                  <Label htmlFor="act-bounce-reason">Reason (Optional)</Label>
                  <select
                    id="act-bounce-reason"
                    value={bounceReasonChoice}
                    onChange={(e) => {
                      setBounceReasonChoice(e.target.value);
                      if (e.target.value !== 'Other') setActionNote('');
                    }}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="">Select a reason…</option>
                    {BOUNCE_REASONS.map((reason) => (
                      <option key={reason} value={reason}>
                        {reason}
                      </option>
                    ))}
                  </select>
                </div>
                {bounceReasonChoice === 'Other' ? (
                  <div className="grid gap-1.5">
                    <Label htmlFor="act-note">Specify Reason</Label>
                    <Input
                      id="act-note"
                      placeholder="Enter custom bounce reason…"
                      value={actionNote}
                      onChange={(e) => setActionNote(e.target.value)}
                    />
                  </div>
                ) : null}
              </>
            ) : (
              <div className="grid gap-1.5">
                <Label htmlFor="act-note">Notes (Optional)</Label>
                <Input
                  id="act-note"
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAction(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant={action?.type === 'bounce' ? 'destructive' : 'default'}
              disabled={acting}
              onClick={() => void handleAction()}
            >
              {acting ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
