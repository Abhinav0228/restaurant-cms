/** How a figure moved against the period before it. */
export interface Change {
  direction: 'up' | 'down' | 'flat' | 'new';
  /** Whole-number percentage, unsigned; null when there's nothing to compare with. */
  pct: number | null;
}

/**
 * Compares two periods. Movements under half a percent read as flat, so small noise doesn't
 * show as a trend; a period after an empty one is "new" rather than an infinite rise.
 */
export function change(current: number, previous: number): Change {
  if (previous <= 0) return current > 0 ? { direction: 'new', pct: null } : { direction: 'flat', pct: null };
  const ratio = (current - previous) / previous;
  if (Math.abs(ratio) < 0.005) return { direction: 'flat', pct: 0 };
  return { direction: ratio > 0 ? 'up' : 'down', pct: Math.round(Math.abs(ratio) * 100) };
}

/** "up 12% on the 7 days before", "level with yesterday", "no sales the 30 days before". */
export function changeText(c: Change, days: number): string {
  const before = days === 1 ? 'yesterday' : `the ${days} days before`;
  switch (c.direction) {
    case 'up': return `up ${c.pct}% on ${before}`;
    case 'down': return `down ${c.pct}% on ${before}`;
    case 'new': return `no sales ${days === 1 ? 'yesterday' : before}`;
    default: return c.pct === null ? `no sales ${before} either` : `level with ${before}`;
  }
}

/** Dashboard ranges: today runs live; longer ranges come from the sales report. */
export const RANGES = [
  { days: 1, label: 'Today' },
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
] as const;
export type RangeDays = (typeof RANGES)[number]['days'];
