import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export type SearchableSelectOption = {
  value: string;
  label: string;
  sublabel?: string;
  keywords?: string;
};

type SearchableSelectProps = {
  value: string;
  onValueChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  listClassName?: string;
  ariaLabel?: string;
  displayText?: string;
  onClear?: () => void;
};

export function SearchableSelect({
  value,
  onValueChange,
  options,
  placeholder = 'Select...',
  searchPlaceholder = 'Type to search...',
  emptyText = 'No matching options',
  disabled = false,
  className,
  triggerClassName,
  listClassName,
  ariaLabel,
  displayText,
  onClear,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  const selected = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;

    const ranked: Array<{ opt: SearchableSelectOption; rank: number }> = [];
    for (const opt of options) {
      const label = opt.label.toLowerCase();
      const keywords = (opt.keywords ?? '').toLowerCase();
      const sublabel = (opt.sublabel ?? '').toLowerCase();

      if (label.startsWith(q)) {
        ranked.push({ opt, rank: 0 });
      } else if (label.split(/[\s/\-(),]+/).some((w) => w.startsWith(q))) {
        ranked.push({ opt, rank: 1 });
      } else if (label.includes(q) || keywords.includes(q)) {
        ranked.push({ opt, rank: 2 });
      } else if (q.length >= 2 && sublabel.includes(q)) {
        ranked.push({ opt, rank: 3 });
      }
    }

    ranked.sort((a, b) => a.rank - b.rank || a.opt.label.localeCompare(b.opt.label));
    return ranked.map((r) => r.opt);
  }, [options, query]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className={cn('relative', className)}>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            aria-label={ariaLabel}
            aria-expanded={open}
            className={cn(
              'flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
              triggerClassName,
            )}
          >
            <span className={cn('truncate text-left', !(selected || displayText) && 'text-muted-foreground')}>
              {displayText ? displayText : selected ? selected.label : placeholder}
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {onClear && (displayText || selected) ? (
                <span
                  role="button"
                  tabIndex={-1}
                  aria-label="Clear selection"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClear();
                  }}
                  className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                >
                  <X className="h-3.5 w-3.5" />
                </span>
              ) : null}
              <ChevronDown className="h-4 w-4 opacity-50" />
            </span>
          </button>
        </PopoverTrigger>

        <PopoverContent
          align="start"
          className="w-(--radix-popover-trigger-width) min-w-[240px] overflow-hidden rounded-2xl border-white/80 bg-popover/95 p-0 shadow-xl backdrop-blur-xl dark:border-white/15"
        >
          <div className="border-b border-border p-1.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-8 rounded-full pl-8 text-xs"
              />
            </div>
          </div>
          <div className={cn('max-h-60 overflow-y-auto p-1', listClassName)}>
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                {emptyText}
              </div>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onValueChange(opt.value);
                      setOpen(false);
                    }}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition-colors',
                      isSelected ? 'bg-accent font-medium text-accent-foreground' : 'hover:bg-accent/60',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate">{opt.label}</p>
                      {opt.sublabel ? (
                        <p className="truncate text-[10px] text-muted-foreground">{opt.sublabel}</p>
                      ) : null}
                    </div>
                    {isSelected ? <Check className="h-3.5 w-3.5 shrink-0 text-primary" /> : null}
                  </button>
                );
              })
            )}
          </div>
        </PopoverContent>
      </div>
    </Popover>
  );
}
