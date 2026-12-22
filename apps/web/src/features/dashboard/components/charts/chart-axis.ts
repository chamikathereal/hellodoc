const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** Computes 5 clean integer Y-axis ticks (0 .. yMax) for bar charts. */
export function computeYAxisTicks(rawMax: number): { yMax: number; ticks: number[] } {
  const safeMax = Math.max(1, Math.ceil(rawMax));
  if (safeMax <= 4) {
    return { yMax: 4, ticks: [0, 1, 2, 3, 4] };
  }
  if (safeMax <= 8) {
    return { yMax: 8, ticks: [0, 2, 4, 6, 8] };
  }
  const targetStep = safeMax / 4;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const residual = targetStep / magnitude;
  const niceBase = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10;
  const step = niceBase * magnitude;
  const yMax = step * 4;
  return { yMax, ticks: [0, step, step * 2, step * 3, yMax] };
}

export function formatShortChartDate(iso: string): string {
  const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  const monthName = SHORT_MONTHS[Number(m[2]) - 1];
  return monthName ? `${m[3]}-${monthName}` : iso;
}
