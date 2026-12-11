import { Reservation } from '@shared/models';

/** Bookings that still take a table (cancelled and no-show ones don't count towards covers). */
export const holdsTable = (r: Reservation) => r.status !== 'Cancelled' && r.status !== 'NoShow';

export interface WeekDay {
  /** "yyyy-MM-dd" in local time. */
  date: string;
  bookings: Reservation[];
  covers: number;
}

export interface Week {
  days: WeekDay[];
  /** Local hours shown as rows, earliest first. */
  hours: number[];
  /** Bookings in one day's hour, sorted by time. */
  at: (date: string, hour: number) => Reservation[];
  /** Busiest day's covers, for scaling the day headers. */
  maxCovers: number;
}

/** Service hours a grid always shows, so a quiet week still reads as a week of lunches and dinners. */
const OPEN_FROM = 12;
const OPEN_UNTIL = 22;

const pad = (n: number) => String(n).padStart(2, '0');
export const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const noon = (date: string) => new Date(date + 'T12:00:00');

/** Monday of the week that holds `date` ("yyyy-MM-dd"). */
export function weekStart(date: string): string {
  const d = noon(date);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return localDate(d);
}

/** The seven dates, Monday first, of the week that holds `date`. */
export function weekDates(date: string): string[] {
  const start = noon(weekStart(date));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return localDate(d);
  });
}

/** ISO bounds [from, to) of that week, for the reservations query. */
export function weekRange(date: string): { from: string; to: string } {
  const dates = weekDates(date);
  const end = new Date(dates[6] + 'T00:00:00');
  end.setDate(end.getDate() + 1);
  return { from: new Date(dates[0] + 'T00:00:00').toISOString(), to: end.toISOString() };
}

/** Lays one week's bookings out on a day-by-hour grid. */
export function buildWeek(reservations: Reservation[], date: string): Week {
  const dates = weekDates(date);
  const cells = new Map<string, Reservation[]>();
  const days = new Map<string, WeekDay>(dates.map((d) => [d, { date: d, bookings: [], covers: 0 }]));
  let first = OPEN_FROM;
  let last = OPEN_UNTIL;
  for (const r of [...reservations].sort((a, b) => a.reservedFor.localeCompare(b.reservedFor))) {
    const at = new Date(r.reservedFor);
    const day = days.get(localDate(at));
    if (!day) continue;
    const hour = at.getHours();
    day.bookings.push(r);
    if (holdsTable(r)) day.covers += r.partySize;
    const key = `${day.date}|${hour}`;
    cells.set(key, [...(cells.get(key) ?? []), r]);
    first = Math.min(first, hour);
    last = Math.max(last, hour);
  }
  const list = [...days.values()];
  return {
    days: list,
    hours: Array.from({ length: last - first + 1 }, (_, i) => first + i),
    at: (d, h) => cells.get(`${d}|${h}`) ?? [],
    maxCovers: Math.max(0, ...list.map((d) => d.covers)),
  };
}
