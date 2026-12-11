import { Order } from '@shared/models';
import { PASS_MINUTES, byUrgency, ticketTimer } from '@shared/utils/ticket-timer';

const NOW = Date.parse('2026-12-11T13:00:00Z');
const ago = (min: number) => new Date(NOW - min * 60000).toISOString();

const order = (over: Partial<Order> = {}): Order => ({
  id: 'o1', number: 1001, type: 'DineIn', status: 'Pending', tableId: 't1', tableLabel: 'T1', tableSessionId: 's1',
  customerName: null, notes: null, items: [],
  subtotal: 0, discountPercent: 0, discountAmount: 0, serviceChargeAmount: 0, taxAmount: 0, total: 0,
  expectedPrepMinutes: 20, isDelayed: false, placedAt: ago(0), acceptedAt: null, preparingAt: null,
  readyAt: null, servedAt: null, completedAt: null, cancelledAt: null, cancelReason: null,
  ...over,
});

describe('ticketTimer', () => {
  it('runs against the prep time and turns to warn at three quarters, late once it is used up', () => {
    expect(ticketTimer(order({ placedAt: ago(5) }), NOW)).toMatchObject({ state: 'ok', minutes: 5, target: 20, progress: 0.25 });
    expect(ticketTimer(order({ placedAt: ago(15) }), NOW).state).toBe('warn');
    expect(ticketTimer(order({ placedAt: ago(20) }), NOW)).toMatchObject({ state: 'late', progress: 1 });
    expect(ticketTimer(order({ placedAt: ago(45) }), NOW).progress).toBe(1);
  });

  it('counts from when cooking started, like the server does', () => {
    const o = order({ status: 'Preparing', placedAt: ago(30), acceptedAt: ago(25), preparingAt: ago(4) });
    expect(ticketTimer(o, NOW)).toMatchObject({ state: 'ok', minutes: 4, label: 'Cooking for' });
    expect(ticketTimer(order({ status: 'Accepted', placedAt: ago(30), acceptedAt: ago(2) }), NOW).minutes).toBe(2);
  });

  it('is late whenever the server has flagged a delay', () => {
    expect(ticketTimer(order({ status: 'Preparing', preparingAt: ago(1), isDelayed: true }), NOW).state).toBe('late');
  });

  it('times food on the pass from when it was marked ready', () => {
    const ready = (min: number) => order({ status: 'Ready', placedAt: ago(40), readyAt: ago(min), isDelayed: true });
    expect(ticketTimer(ready(1), NOW)).toMatchObject({ state: 'ok', target: PASS_MINUTES, label: 'Ready for' });
    expect(ticketTimer(ready(6), NOW).state).toBe('warn');
    expect(ticketTimer(ready(PASS_MINUTES), NOW).state).toBe('late');
  });

  it('stops once the order has left the kitchen', () => {
    for (const status of ['Served', 'Completed', 'Cancelled'] as const) {
      expect(ticketTimer(order({ status, placedAt: ago(90) }), NOW).state).toBe('none');
    }
  });

  it('never runs backwards when clocks disagree', () => {
    expect(ticketTimer(order({ placedAt: new Date(NOW + 60000).toISOString() }), NOW)).toMatchObject({ minutes: 0, state: 'ok' });
  });

  it('allows at least a minute when an order has no prep time', () => {
    expect(ticketTimer(order({ expectedPrepMinutes: 0, placedAt: ago(0.5) }), NOW).target).toBe(1);
  });
});

describe('byUrgency', () => {
  it('puts late tickets first, then the closest to late, then the oldest', () => {
    const late = order({ id: 'late', placedAt: ago(25) });
    const warn = order({ id: 'warn', placedAt: ago(16) });
    const fresh = order({ id: 'fresh', placedAt: ago(2) });
    const older = order({ id: 'older', placedAt: ago(2), expectedPrepMinutes: 40 });
    expect(byUrgency([fresh, older, warn, late], NOW).map((o) => o.id)).toEqual(['late', 'warn', 'fresh', 'older']);
  });
});
