import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
export function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)); }

const COMPACT_TIERS: Array<{ threshold: number; suffix: string }> = [
  { threshold: 1_000_000_000, suffix: 'B' },
  { threshold: 1_000_000, suffix: 'M' },
  { threshold: 100_000, suffix: 'K' },
];

/**
 * Formats a monetary value for card display using K/M/B suffixes starting at
 * 100,000 with 2 decimal places and standard half-up rounding, without altering
 * underlying values. Values below 100,000 are shown in full to 2 decimals.
 */
export function formatCompactMoney(value: string | number): string {
  const num = typeof value === 'number' ? value : parseFloat(value);
  if (!Number.isFinite(num)) return String(value);

  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);

  const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

  for (let i = 0; i < COMPACT_TIERS.length; i += 1) {
    const { threshold, suffix } = COMPACT_TIERS[i];
    if (abs >= threshold) {
      const scaled = round2(abs / (suffix === 'K' ? 1_000 : threshold));
      if (scaled >= 1000 && i > 0) {
        const next = COMPACT_TIERS[i - 1];
        return `${sign}${round2(abs / next.threshold).toFixed(2)}${next.suffix}`;
      }
      return `${sign}${scaled.toFixed(2)}${suffix}`;
    }
  }

  const rounded = round2(abs);
  if (rounded >= 100_000) {
    return `${sign}${round2(abs / 1_000).toFixed(2)}K`;
  }
  return `${sign}${rounded.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

