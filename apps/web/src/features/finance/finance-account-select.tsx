import { useEffect } from 'react';
import { Wallet } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { BankLogo } from './bank-select';
import {
  defaultAccountIdForMethod,
  formatLkr,
  useFinanceAccounts,
  type FinanceAccount,
  type FinanceAccountType,
} from './finance-api';

type Props = {
  /** Payment method string (CASH, BANK_TRANSFER, CARD_EXTERNAL, CARD, etc.) */
  method: string;
  value: string;
  onChange: (accountId: string) => void;
  /** Restrict explicitly to CASH or BANK accounts instead of deriving from method */
  accountType?: FinanceAccountType;
  /** Prefer accounts marked as Main Income (IN) or Main Expense (OUT) */
  flow?: 'IN' | 'OUT';
  /** Optional outflow amount to check against the selected account's available balance */
  requiredAmount?: number;
  disabled?: boolean;
  className?: string;
  id?: string;
  placeholder?: string;
};

function AccountIcon({ account }: { account: FinanceAccount }) {
  if (account.accountType === 'CASH') {
    return <Wallet className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />;
  }
  return (
    <BankLogo
      bankName={account.bankName}
      className="size-5 rounded-sm p-0"
      iconClassName="size-3.5"
    />
  );
}

export function FinanceAccountSelect({
  method,
  value,
  onChange,
  accountType,
  flow,
  requiredAmount,
  disabled,
  className,
  id,
  placeholder,
}: Props) {
  const { data } = useFinanceAccounts();
  const accounts = data?.items ?? [];

  const targetType: FinanceAccountType =
    accountType ?? (method.trim().toUpperCase() === 'CASH' ? 'CASH' : 'BANK');

  const filtered = accounts.filter((a) => a.active && a.accountType === targetType);
  const options =
    flow === 'IN'
      ? [...filtered].sort((a, b) => Number(b.isMainIncome) - Number(a.isMainIncome))
      : flow === 'OUT'
        ? [...filtered].sort((a, b) => Number(b.isMainExpense) - Number(a.isMainExpense))
        : filtered;

  useEffect(() => {
    if (options.length === 0) return;
    const exists = options.some((a) => a.id === value);
    if (!exists) {
      const next = defaultAccountIdForMethod(options, targetType, flow);
      if (next && next !== value) {
        onChange(next);
      }
    }
  }, [options, targetType, flow, value, onChange]);

  const selectedAccount = options.find((acc) => acc.id === value);
  const insufficient =
    selectedAccount !== undefined &&
    typeof requiredAmount === 'number' &&
    Number.isFinite(requiredAmount) &&
    requiredAmount > selectedAccount.availableBalance + 0.005;

  return (
    <div className="space-y-1">
      <Select
        value={selectedAccount ? selectedAccount.id : undefined}
        onValueChange={onChange}
        disabled={disabled || options.length === 0}
      >
        <SelectTrigger
          id={id}
          className={cn(
            'h-9 w-full rounded-md border-input bg-background px-3 text-sm shadow-xs',
            className,
          )}
        >
          <SelectValue
            placeholder={
              options.length === 0
                ? (placeholder ?? `No active ${targetType === 'CASH' ? 'cash drawer' : 'bank account'} found`)
                : (placeholder ?? (targetType === 'CASH' ? 'Select cash drawer' : 'Select bank account'))
            }
          >
            {selectedAccount ? (
              <span className="flex min-w-0 items-center gap-2">
                <AccountIcon account={selectedAccount} />
                <span className="truncate font-medium">
                  {selectedAccount.name}
                  {selectedAccount.accountNumber ? ` (${selectedAccount.accountNumber})` : ''}
                </span>
              </span>
            ) : null}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="max-h-72">
          {options.map((acc) => (
            <SelectItem key={acc.id} value={acc.id}>
              <span className="flex items-center gap-2.5">
                <AccountIcon account={acc} />
                <span className="truncate">
                  {acc.name}
                  {acc.accountNumber ? (
                    <span className="ml-1 text-xs text-muted-foreground tabular-nums">
                      ({acc.accountNumber})
                    </span>
                  ) : null}
                </span>
                {acc.accountType === 'BANK' && acc.isMainIncome ? (
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                    IN
                  </span>
                ) : null}
                {acc.accountType === 'BANK' && acc.isMainExpense ? (
                  <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                    OUT
                  </span>
                ) : null}
                {acc.accountType === 'CASH' && acc.isDefault ? (
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                    Default
                  </span>
                ) : null}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {selectedAccount ? (
        insufficient ? (
          <p className="text-[11px] font-medium text-destructive">
            Insufficient balance in {selectedAccount.name}. Available:{' '}
            <span className="tabular-nums">{formatLkr(selectedAccount.availableBalance)}</span>
            {selectedAccount.accountType === 'BANK' && selectedAccount.odLimit > 0 ? ' (incl. OD)' : ''}
          </p>
        ) : (
          <p className="text-[11px] text-muted-foreground">
            Available balance:{' '}
            <span className="font-semibold text-foreground tabular-nums">
              {formatLkr(selectedAccount.availableBalance)}
            </span>
          </p>
        )
      ) : null}
    </div>
  );
}
