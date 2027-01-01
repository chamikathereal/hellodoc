import * as React from 'react';
import { DayPicker, type DropdownProps } from 'react-day-picker';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import 'react-day-picker/style.css';

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

function Calendar({ className, classNames, showOutsideDays = true, ...props }: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn('p-3', className)}
      classNames={{
        months: 'flex flex-col sm:flex-row gap-4',
        month: 'space-y-3',
        month_caption: 'flex justify-center pt-1 pb-2 relative items-center',
        caption_label: 'text-sm font-semibold inline-flex items-center gap-1',
        dropdowns: 'flex items-center gap-3',
        dropdown_root:
          'relative inline-flex items-center px-1 py-0.5 text-sm font-semibold hover:text-primary transition-colors',
        dropdown: 'absolute inset-0 opacity-0 cursor-pointer',
        nav: 'flex items-center gap-1',
        button_previous: cn(
          buttonVariants({ variant: 'outline' }),
          'absolute left-1 top-1 size-8 rounded-full bg-background p-0 text-foreground/80 hover:bg-muted',
        ),
        button_next: cn(
          buttonVariants({ variant: 'outline' }),
          'absolute right-1 top-1 size-8 rounded-full bg-background p-0 text-foreground/80 hover:bg-muted',
        ),
        month_grid: 'w-full border-collapse space-y-1',
        weekdays: 'flex',
        weekday: 'text-muted-foreground rounded-md w-8 font-normal text-[0.8rem]',
        week: 'flex w-full mt-2',
        day: 'relative p-0 text-center text-sm focus-within:relative focus-within:z-20',
        day_button: cn(
          buttonVariants({ variant: 'ghost' }),
          'size-8 rounded-full p-0 font-normal aria-selected:opacity-100',
        ),
        selected:
          'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground rounded-full',
        today:
          'rounded-full bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] font-semibold text-[var(--doctor-accent-text,#2563EB)] ring-1 ring-[var(--doctor-accent,#2563EB)]/30',
        outside: 'text-muted-foreground opacity-50',
        disabled: 'text-muted-foreground opacity-50',
        range_middle: 'aria-selected:bg-accent aria-selected:text-accent-foreground',
        hidden: 'invisible',
        ...classNames,
      }}
      components={{
        Dropdown: ({ value, onChange, options, 'aria-label': ariaLabel }: DropdownProps) => (
          <Select
            value={value != null ? String(value) : undefined}
            onValueChange={(next) => {
              onChange?.({
                target: { value: next },
              } as unknown as React.ChangeEvent<HTMLSelectElement>);
            }}
          >
            <SelectTrigger
              aria-label={ariaLabel}
              className="h-7 w-auto gap-1 rounded-full border-white/80 bg-white/70 px-2.5 text-xs font-semibold text-foreground shadow-none backdrop-blur-sm hover:bg-white dark:border-white/15 dark:bg-slate-900/55"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-2xl border-white/80 bg-white/95 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
              {options?.map((opt) => (
                <SelectItem
                  key={opt.value}
                  value={String(opt.value)}
                  disabled={opt.disabled}
                  className="rounded-xl text-xs"
                >
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ),
        Chevron: ({ orientation }) => {
          if (orientation === 'left') return <ChevronLeft className="size-4" />;
          if (orientation === 'right') return <ChevronRight className="size-4" />;
          return <ChevronDown className="size-3.5 text-muted-foreground" />;
        },
      }}
      {...props}
    />
  );
}

Calendar.displayName = 'Calendar';

export { Calendar };
