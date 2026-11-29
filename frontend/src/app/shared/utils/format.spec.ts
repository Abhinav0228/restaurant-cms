import { elapsed, formatMoney, formatTimeOfDay } from '@shared/utils/format';

describe('formatting', () => {
  it('shows whole amounts without decimals and others with exactly two', () => {
    expect(formatMoney(1200, 'INR')).toBe('₹1,200');
    expect(formatMoney(1058.4, 'INR')).toBe('₹1,058.40');
    expect(formatMoney(150000, 'INR')).toBe('₹1,50,000'); // Indian digit grouping
  });

  it('describes elapsed time', () => {
    const now = Date.parse('2026-11-09T12:00:00Z');
    expect(elapsed('2026-11-09T11:59:40Z', now)).toBe('<1 min');
    expect(elapsed('2026-11-09T11:48:00Z', now)).toBe('12 min');
    expect(elapsed('2026-11-09T10:30:00Z', now)).toBe('1 h 30 min');
    expect(elapsed(null, now)).toBe('');
  });

  it('formats a serving time', () => {
    expect(formatTimeOfDay('07:00:00')).toMatch(/7:00/);
    expect(formatTimeOfDay(null)).toBe('');
  });
});
