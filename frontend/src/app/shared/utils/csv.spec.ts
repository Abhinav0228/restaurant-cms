import { Order } from '@shared/models';
import { ORDER_CSV_HEADER, csvCell, itemsSummary, ordersFileName, ordersToCsv, toCsv } from '@shared/utils/csv';

const order = (over: Partial<Order> = {}): Order => ({
  id: 'o1', number: 101, type: 'DineIn', status: 'Served', tableId: 't2', tableLabel: 'T2', tableSessionId: 's1',
  customerName: null, notes: null,
  items: [
    { id: 'i1', menuItemId: 'pizza', name: 'Margherita', unitPrice: 500, quantity: 2, notes: null, lineTotal: 1360,
      modifiers: [{ name: 'Burrata', priceDelta: 180 }] },
    { id: 'i2', menuItemId: 'soda', name: 'Lime soda', unitPrice: 120, quantity: 1, notes: null, lineTotal: 120, modifiers: [] },
  ],
  subtotal: 1480, discountPercent: 10, discountAmount: 148, serviceChargeAmount: 66.6, taxAmount: 69.93, total: 1468.53,
  expectedPrepMinutes: 15, isDelayed: false, placedAt: '2026-12-10T13:05:00Z',
  acceptedAt: null, preparingAt: null, readyAt: null, servedAt: null, completedAt: null, cancelledAt: null, cancelReason: null,
  ...over,
});

const lines = (csv: string) => csv.trimEnd().split('\r\n');

describe('csv', () => {
  it('quotes only when needed and doubles inner quotes', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a, b')).toBe('"a, b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
    expect(csvCell(null)).toBe('');
    expect(csvCell(12.5)).toBe('12.5');
    expect(csvCell(NaN)).toBe('');
  });

  it('defuses text a spreadsheet would run as a formula', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell('+91 98765')).toBe("'+91 98765");
    expect(csvCell('@me')).toBe("'@me");
  });

  it('joins rows with CRLF', () => {
    expect(toCsv([['a', 1], ['b', null]])).toBe('a,1\r\nb,\r\n');
  });

  it('summarises items with their options', () => {
    expect(itemsSummary(order())).toBe('2× Margherita (Burrata), 1× Lime soda');
  });

  it('writes one row per order, oldest first, then a totals row without cancelled orders', () => {
    const csv = ordersToCsv([
      order({ id: 'o2', number: 102, type: 'Takeaway', tableLabel: null, customerName: 'Asha', placedAt: '2026-12-10T14:00:00Z',
        subtotal: 200, discountAmount: 0, serviceChargeAmount: 0, taxAmount: 10, total: 210 }),
      order(),
      order({ id: 'o3', number: 103, status: 'Cancelled', cancelReason: 'Out of stock', placedAt: '2026-12-10T15:00:00Z', total: 999 }),
    ]);
    const rows = lines(csv);
    expect(rows[0]).toBe(ORDER_CSV_HEADER.join(','));
    expect(rows[1]).toBe('101,2026-12-10T13:05:00Z,Dine in,T2,,Served,"2× Margherita (Burrata), 1× Lime soda",1480,148,66.6,69.93,1468.53,');
    expect(rows[2].startsWith('102,2026-12-10T14:00:00Z,Takeaway,,Asha,Served,')).toBe(true);
    expect(rows[3].endsWith(',Out of stock')).toBe(true);
    expect(rows[4]).toBe('Total,,,,,2 of 3 orders,,1680,148,66.6,79.93,1678.53,');
  });

  it('uses the given time formatter', () => {
    const rows = lines(ordersToCsv([order()], () => '6:35 pm'));
    expect(rows[1].split(',')[1]).toBe('6:35 pm');
  });

  it('writes a totals row even with no orders', () => {
    expect(lines(ordersToCsv([]))[1]).toBe('Total,,,,,0 of 0 orders,,0,0,0,0,0,');
  });

  it('names the file after the local date', () => {
    expect(ordersFileName(new Date(2026, 0, 5))).toBe('orders-2026-01-05.csv');
  });
});
