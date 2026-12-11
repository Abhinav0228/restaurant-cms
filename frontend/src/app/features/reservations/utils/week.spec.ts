import { Reservation } from '@shared/models';
import { buildWeek, holdsTable, weekDates, weekRange, weekStart } from '@features/reservations/utils/week';

let n = 0;
const booking = (localTime: string, over: Partial<Reservation> = {}): Reservation => ({
  id: `r${++n}`, guestName: 'Asha', phone: '98100 00000', email: null, partySize: 2,
  reservedFor: new Date(localTime).toISOString(), notes: null, status: 'Confirmed', tableId: null, tableLabel: null,
  createdAt: '2026-12-01T10:00:00Z',
  ...over,
});

describe('week helpers', () => {
  it('starts weeks on Monday, whatever day is picked', () => {
    expect(weekStart('2026-12-11')).toBe('2026-12-07'); // Friday
    expect(weekStart('2026-12-07')).toBe('2026-12-07'); // Monday
    expect(weekStart('2026-12-13')).toBe('2026-12-07'); // Sunday
  });

  it('lists seven days across a month end', () => {
    expect(weekDates('2026-12-31')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
  });

  it('queries from Monday midnight up to the next Monday', () => {
    const { from, to } = weekRange('2026-12-11');
    expect(from).toBe(new Date('2026-12-07T00:00:00').toISOString());
    expect(to).toBe(new Date('2026-12-14T00:00:00').toISOString());
  });
});

describe('buildWeek', () => {
  it('places bookings by day and hour, in time order', () => {
    const late = booking('2026-12-11T20:45:00');
    const early = booking('2026-12-11T20:00:00');
    const week = buildWeek([late, early, booking('2026-12-08T13:15:00')], '2026-12-11');
    expect(week.at('2026-12-11', 20).map((r) => r.id)).toEqual([early.id, late.id]);
    expect(week.at('2026-12-08', 13)).toHaveLength(1);
    expect(week.at('2026-12-09', 13)).toEqual([]);
  });

  it('counts covers only for bookings that still hold a table', () => {
    const week = buildWeek([
      booking('2026-12-11T19:00:00', { partySize: 4 }),
      booking('2026-12-11T19:30:00', { partySize: 6, status: 'Cancelled' }),
      booking('2026-12-11T21:00:00', { partySize: 3, status: 'NoShow' }),
      booking('2026-12-12T21:00:00', { partySize: 5, status: 'Requested' }),
    ], '2026-12-11');
    expect(week.days.find((d) => d.date === '2026-12-11')).toMatchObject({ covers: 4 });
    expect(week.days.find((d) => d.date === '2026-12-11')!.bookings).toHaveLength(3);
    expect(week.maxCovers).toBe(5);
    expect(holdsTable(booking('2026-12-11T19:00:00', { status: 'Seated' }))).toBe(true);
  });

  it('shows lunch to dinner, stretching for early or late bookings', () => {
    expect(buildWeek([], '2026-12-11').hours).toEqual([12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]);
    const hours = buildWeek([booking('2026-12-09T09:30:00'), booking('2026-12-10T23:15:00')], '2026-12-11').hours;
    expect(hours[0]).toBe(9);
    expect(hours.at(-1)).toBe(23);
  });

  it('ignores bookings outside the week', () => {
    const week = buildWeek([booking('2026-12-14T20:00:00'), booking('2026-12-06T20:00:00')], '2026-12-11');
    expect(week.days.every((d) => d.bookings.length === 0)).toBe(true);
    expect(week.maxCovers).toBe(0);
  });
});
