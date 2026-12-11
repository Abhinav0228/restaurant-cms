import { Reservation, ReservationStatus } from '@shared/models';
import { arrivals, telHref, whenText } from '@features/dashboard/utils/arrivals';

const NOW = Date.parse('2026-12-11T14:00:00Z');
const inMin = (min: number) => new Date(NOW + min * 60000).toISOString();

const booking = (id: string, min: number, status: ReservationStatus = 'Confirmed'): Reservation => ({
  id, guestName: id, phone: '+91 98100 00000', email: null, partySize: 2, reservedFor: inMin(min), notes: null,
  status, tableId: null, tableLabel: null, createdAt: '2026-12-01T10:00:00Z',
});

describe('arrivals', () => {
  it('lists bookings still to look after, soonest first', () => {
    const list = arrivals([booking('later', 180), booking('soon', 25), booking('requested', 90, 'Requested'), booking('late', -10)], NOW);
    expect(list.map((a) => a.booking.id)).toEqual(['late', 'soon', 'requested', 'later']);
  });

  it('flags soon, overdue and unconfirmed bookings', () => {
    const [late, soon, later, requested] = arrivals(
      [booking('late', -5), booking('soon', 30), booking('requested', 45, 'Requested'), booking('later', 31)], NOW);
    expect(late).toMatchObject({ overdue: true, soon: false, minutesAway: -5 });
    expect(soon).toMatchObject({ soon: true, overdue: false });
    expect(later).toMatchObject({ soon: false, booking: { id: 'later' } });
    expect(requested).toMatchObject({ unconfirmed: true });
  });

  it('drops bookings that are seated, over or past the no-show grace time', () => {
    const list = arrivals([
      booking('seated', 10, 'Seated'), booking('done', -90, 'Completed'), booking('cancelled', 30, 'Cancelled'),
      booking('noshow', -30, 'NoShow'), booking('gone', -21), booking('edge', -20),
    ], NOW);
    expect(list.map((a) => a.booking.id)).toEqual(['edge']);
  });
});

describe('whenText', () => {
  it('reads like a host would say it', () => {
    expect(whenText(0)).toBe('now');
    expect(whenText(25)).toBe('in 25 min');
    expect(whenText(60)).toBe('in 1 h');
    expect(whenText(125)).toBe('in 2 h 5 min');
    expect(whenText(-12)).toBe('12 min late');
  });
});

describe('telHref', () => {
  it('keeps only what a dialler needs', () => {
    expect(telHref('+91 98100-00000')).toBe('tel:+919810000000');
    expect(telHref('(080) 4123 4567')).toBe('tel:08041234567');
  });
});
