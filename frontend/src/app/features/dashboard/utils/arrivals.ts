import { Reservation } from '@shared/models';

/** Guests are due "soon" inside this window, so the host can get their table ready. */
export const SOON_MINUTES = 30;
/** Matches the no-show job: a confirmed booking is released this long after its time. */
export const GRACE_MINUTES = 20;

export interface Arrival {
  booking: Reservation;
  /** Minutes until the booking time; negative once it has passed. */
  minutesAway: number;
  /** Due within {@link SOON_MINUTES}. */
  soon: boolean;
  /** Booking time has passed and the guests haven't been seated yet. */
  overdue: boolean;
  /** Still waiting for the restaurant to confirm it. */
  unconfirmed: boolean;
}

/**
 * Today's bookings the host still has to look after, soonest first: anything requested or confirmed
 * that is still to come or at most {@link GRACE_MINUTES} late. Seated, finished, cancelled and
 * no-show bookings drop off.
 */
export function arrivals(bookings: Reservation[], now = Date.now()): Arrival[] {
  return bookings
    .filter((r) => r.status === 'Requested' || r.status === 'Confirmed')
    .map((r) => {
      const minutesAway = Math.ceil((Date.parse(r.reservedFor) - now) / 60000);
      return {
        booking: r,
        minutesAway,
        soon: minutesAway >= 0 && minutesAway <= SOON_MINUTES,
        overdue: minutesAway < 0,
        unconfirmed: r.status === 'Requested',
      };
    })
    .filter((a) => a.minutesAway >= -GRACE_MINUTES)
    .sort((a, b) => a.minutesAway - b.minutesAway);
}

/** "now", "in 25 min", "in 2 h 5 min", "12 min late". */
export function whenText(minutesAway: number): string {
  if (minutesAway === 0) return 'now';
  const abs = Math.abs(minutesAway);
  const span = abs < 60 ? `${abs} min` : `${Math.floor(abs / 60)} h${abs % 60 ? ` ${abs % 60} min` : ''}`;
  return minutesAway > 0 ? `in ${span}` : `${span} late`;
}

/** A phone number as a tel: link (digits and a leading +). */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;
