import { Building2 } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useClinicBanks, type CatalogBank } from './finance-api';

function findBankMatch(banks: CatalogBank[] | undefined, bankName: string | null | undefined) {
  if (!banks || !bankName?.trim()) return undefined;
  const target = bankName.trim().toLowerCase();
  return banks.find((b) => b.name.trim().toLowerCase() === target);
}

export function BankLogo({
  bankName,
  logoUrl,
  className,
  iconClassName,
}: {
  bankName?: string | null;
  logoUrl?: string | null;
  className?: string;
  iconClassName?: string;
}) {
  const { data: banks } = useClinicBanks();
  const resolvedUrl = logoUrl ?? findBankMatch(banks, bankName)?.logoUrl ?? null;

  if (!resolvedUrl) {
    return <Building2 className={cn('size-4 shrink-0 text-[#2563EB] dark:text-sky-400', iconClassName)} />;
  }

  return (
    <img
      src={resolvedUrl}
      alt={bankName ? `${bankName} logo` : 'Bank logo'}
      className={cn(
        'size-6 shrink-0 rounded-md bg-white object-contain p-0.5 ring-1 ring-black/5',
        className,
      )}
    />
  );
}

export function BankSelect({
  id,
  value,
  onValueChange,
  placeholder = 'Select bank',
  className,
}: {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const { data: banks = [], isLoading } = useClinicBanks();
  const hasExactMatch = value ? banks.some((b) => b.name === value) : true;
  const selectedBank = findBankMatch(banks, value);

  return (
    <Select value={value || undefined} onValueChange={onValueChange} disabled={isLoading}>
      <SelectTrigger id={id} className={cn('w-full', className)}>
        <SelectValue placeholder={isLoading ? 'Loading banks…' : placeholder}>
          {value ? (
            <span className="flex min-w-0 items-center gap-2">
              <BankLogo
                bankName={value}
                logoUrl={selectedBank?.logoUrl}
                className="size-5 rounded-sm p-0"
                iconClassName="size-3.5"
              />
              <span className="truncate">{value}</span>
            </span>
          ) : null}
        </SelectValue>
      </SelectTrigger>
      <SelectContent className="max-h-72">
        {!hasExactMatch && value ? (
          <SelectItem value={value}>
            <span className="flex items-center gap-2.5">
              <BankLogo bankName={value} className="size-5 rounded-sm p-0" iconClassName="size-3.5" />
              <span>{value}</span>
            </span>
          </SelectItem>
        ) : null}
        {banks.map((bank) => (
          <SelectItem key={bank.id} value={bank.name}>
            <span className="flex items-center gap-2.5">
              <BankLogo
                bankName={bank.name}
                logoUrl={bank.logoUrl}
                className="size-5 rounded-sm p-0"
                iconClassName="size-3.5"
              />
              <span>{bank.name}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
