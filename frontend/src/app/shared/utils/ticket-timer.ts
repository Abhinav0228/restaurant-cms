import { Order } from '@shared/models';

/** How a ticket's clock reads: on time, getting close, or overdue. `none` once the order has left the kitchen. */
export type TimerState = 'none' | 'ok' | 'warn' | 'late';

export interface TicketTimer {
  state: TimerState;
  /** What the clock is measuring, for screen readers and tooltips. */
  label: string;
  /** Whole minutes on the clock. */
  minutes: number;
  /** Minutes allowed before the ticket counts as late. */
  target: number;
  /** 0..1 share of the allowed time used (capped at 1). */
  progress: number;
}

/** Share of the allowed time after which a ticket turns to "warn". */
export const WARN_AT = 0.75;
/** Minutes food may sit on the pass before it should be carried out. */
export const PASS_MINUTES = 8;

const NONE: TicketTimer = { state: 'none', label: '', minutes: 0, target: 0, progress: 0 };

/**
 * The live clock for one kitchen ticket.
 *
 * - New, accepted and cooking orders run against the order's expected prep time, counted from when
 *   cooking started (or, before that, from when it was accepted or placed) – the same start the
 *   server uses to flag a delay.
 * - Food that is ready runs against {@link PASS_MINUTES}, counted from when it was marked ready,
 *   so dishes don't go cold on the pass.
 *
 * A ticket the server has already flagged as delayed is always late.
 */
export function ticketTimer(o: Order, now = Date.now()): TicketTimer {
  let since: string | null;
  let target: number;
  let label: string;
  switch (o.status) {
    case 'Pending':
    case 'Accepted':
    case 'Preparing':
      since = o.preparingAt ?? o.acceptedAt ?? o.placedAt;
      target = Math.max(1, o.expectedPrepMinutes);
      label = o.status === 'Preparing' ? 'Cooking for' : 'Waiting for';
      break;
    case 'Ready':
      since = o.readyAt ?? o.placedAt;
      target = PASS_MINUTES;
      label = 'Ready for';
      break;
    default:
      return NONE;
  }
  const ms = Math.max(0, now - Date.parse(since));
  const minutes = Math.floor(ms / 60000);
  const used = ms / (target * 60000);
  const state: TimerState = (o.isDelayed && o.status !== 'Ready') || used >= 1 ? 'late' : used >= WARN_AT ? 'warn' : 'ok';
  return { state, label, minutes, target, progress: Math.min(1, used) };
}

/** Orders sorted so the most overdue ticket comes first, then oldest first. */
export function byUrgency(orders: Order[], now = Date.now()): Order[] {
  const rank: Record<TimerState, number> = { late: 0, warn: 1, ok: 2, none: 3 };
  return orders
    .map((o) => ({ o, t: ticketTimer(o, now) }))
    .sort((a, b) => rank[a.t.state] - rank[b.t.state] || b.t.progress - a.t.progress || a.o.placedAt.localeCompare(b.o.placedAt))
    .map((x) => x.o);
}
