import { TestBed } from '@angular/core/testing';
import { MockDb, MockProblem, servingNow } from '@core/mock/mock-db';
import { demoQrKey } from '@core/mock/demo-keys';

/** Guests reach a table through its QR key, never its code. */
const key = (code: string, slug = 'ember-oak') => demoQrKey(slug, code);

/** The mock API mirrors the backend rules; these tests keep the two in step. */
describe('MockDb business rules', () => {
  let db: MockDb;

  beforeEach(() => {
    localStorage.clear();
    db = TestBed.inject(MockDb);
    db.reset();
    db.useSlug('ember-oak');
  });

  const itemByName = (name: string) => db.items().find((i) => i.name === name)!;
  const line = (name: string, quantity = 1, modifierOptionIds: string[] = []) =>
    ({ menuItemId: itemByName(name).id, quantity, modifierOptionIds, notes: null });

  it('a QR order seats the table and links the order to its session', () => {
    const order = db.placeQrOrder(key('T2'), { customerName: null, notes: null, lines: [line('Crispy calamari', 2)] });
    const detail = db.tableDetail(order.tableId!);

    expect(order.status).toBe('Pending');
    expect(detail.table.status).toBe('Occupied');
    expect(order.tableSessionId).toBe(detail.session!.id);
    expect(detail.orders.map((o) => o.id)).toEqual([order.id]);
  });

  it('a second order joins the same session and adds to the running bill', () => {
    const a = db.placeQrOrder(key('T2'), { customerName: null, notes: null, lines: [line('Crispy calamari')] });
    db.placeQrOrder(key('T2'), { customerName: null, notes: null, lines: [line('Kokum cooler', 2)] });
    const detail = db.tableDetail(a.tableId!);
    expect(detail.orders.length).toBe(2);
    expect(detail.table.openOrderCount).toBe(2);
    // (420 + 360) − 10% weekday offer = 702, + 5% tax = 737.10
    expect(detail.bill!.total).toBeCloseTo(737.1, 2);
  });

  it('rejects sold-out items', () => {
    db.setAvailability(itemByName('Margherita').id, false);
    expect(() => db.placeQrOrder(key('T1'), { customerName: null, notes: null, lines: [line('Margherita')] })).toThrowError(MockProblem);
  });

  it('enforces required option groups', () => {
    const flatWhite = itemByName('Flat white');
    const large = flatWhite.modifierGroups[0].options[1];
    expect(() => db.placeQrOrder(key('T1'), { customerName: null, notes: null, lines: [line('Flat white')] })).toThrowError(/Choose at least 1/);
    const o = db.placeQrOrder(key('T1'), { customerName: null, notes: null, lines: [line('Flat white', 1, [large.id])] });
    expect(o.subtotal).toBe(250);
  });

  it('only settles a bill once every order is served, then the table needs clearing', () => {
    const o = db.placeQrOrder(key('T3'), { customerName: null, notes: null, lines: [line('Crispy calamari')] });
    expect(() => db.closeTable(o.tableId!)).toThrowError(/Serve or cancel/);

    for (const s of ['Accepted', 'Preparing', 'Ready', 'Served'] as const) db.changeOrderStatus(o.id, s, null);
    const closed = db.closeTable(o.tableId!);
    expect(closed.table.status).toBe('Cleaning');
    expect(closed.orders[0].status).toBe('Completed');

    expect(() => db.placeQrOrder(key('T3'), { customerName: null, notes: null, lines: [line('Crispy calamari')] })).toThrowError(/being cleaned/);
    expect(db.markClean(o.tableId!).status).toBe('Free');
  });

  it('blocks invalid status moves and cancelling without a reason', () => {
    const o = db.placeQrOrder(key('T1'), { customerName: null, notes: null, lines: [line('Crispy calamari')] });
    expect(() => db.changeOrderStatus(o.id, 'Served', null)).toThrowError(/cannot move/);
    expect(() => db.changeOrderStatus(o.id, 'Cancelled', '')).toThrowError(/reason/);
  });

  it('takeaway orders need a name and carry no service charge', () => {
    db.updateSettings({ ...db.settings(), serviceChargePercent: 10 });
    expect(() => db.placeStaffOrder({ type: 'Takeaway', tableId: null, customerName: '', notes: null, lines: [line('Crispy calamari')] }))
      .toThrowError(/customer name/);
    const o = db.placeStaffOrder({ type: 'Takeaway', tableId: null, customerName: 'Ravi', notes: null, lines: [line('Crispy calamari')] });
    expect(o.serviceChargeAmount).toBe(0);
    expect(o.status).toBe('Accepted');
  });

  it('keeps category names unique and blocks deleting a section that has items', () => {
    expect(() => db.saveCategory({ name: 'mains', description: null, isActive: true, availableFrom: null, availableUntil: null })).toThrowError(/already exists/);
    const mains = db.categories().find((c) => c.name === 'Mains')!;
    expect(() => db.deleteCategory(mains.id)).toThrowError(/items first/);
  });
});

describe('servingNow', () => {
  const at = (h: number, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; };
  it('handles normal and overnight windows', () => {
    const breakfast = { isActive: true, availableFrom: '07:00:00', availableUntil: '11:30:00' };
    const late = { isActive: true, availableFrom: '22:00:00', availableUntil: '02:00:00' };
    expect(servingNow(breakfast, at(8))).toBe(true);
    expect(servingNow(breakfast, at(11, 30))).toBe(false);
    expect(servingNow(late, at(23))).toBe(true);
    expect(servingNow(late, at(1))).toBe(true);
    expect(servingNow(late, at(12))).toBe(false);
    expect(servingNow({ isActive: false, availableFrom: null, availableUntil: null })).toBe(false);
  });

});

describe('MockDb multi-tenancy', () => {
  let db: MockDb;

  beforeEach(() => {
  localStorage.clear();
  db = TestBed.inject(MockDb);
  db.reset();
  db.useSlug('ember-oak');
  });

  const line = (name: string) => ({ menuItemId: db.items().find((i) => i.name === name)!.id, quantity: 1, modifierOptionIds: [], notes: null });

  it('keeps each restaurant\'s tables and orders apart', () => {
    db.placeQrOrder(key('T2'), { customerName: null, notes: null, lines: [line('Crispy calamari')] });
    const emberTables = db.tables().length;

    db.useSlug('blue-door');
    expect(db.tables().length).not.toBe(emberTables);
    expect(db.orders({}).totalCount).toBe(0);
    expect(db.tableDetail(db.tables().find((t) => t.code === 'T2')!.id).orders).toEqual([]);
  });

  it('numbers orders per restaurant', () => {
    const a = db.placeQrOrder(key('T1'), { customerName: null, notes: null, lines: [line('Kokum cooler')] });
    db.useSlug('blue-door');
    const cooler = db.items().find((i) => i.name === 'Kokum cooler')!;
    const b = db.placeQrOrder(key('T1', 'blue-door'), { customerName: null, notes: null, lines: [{ menuItemId: cooler.id, quantity: 1, modifierOptionIds: [], notes: null }] });
    expect(a.number).toBe(1001);
    expect(b.number).toBe(1001);
  });

  it('turns away unknown and suspended restaurants', () => {
    expect(() => db.useSlug('nowhere')).toThrowError(/could not be found/);
    const blue = db.tenants().find((t) => t.slug === 'blue-door')!;
    db.updateSubscription(blue.id, { plan: blue.plan, status: 'Suspended' });
    expect(() => db.useSlug('blue-door')).toThrowError(/not available/);
    expect(() => db.login('owner@bluedoor.local', 'ChangeMe!123')).toThrowError(/suspended/);
  });

  it('enforces the plan\'s table limit', () => {
    db.useSlug('blue-door'); // Starter: 15 tables, starts with 6
    for (let i = 0; i < 9; i++) db.saveTable({ code: `X${i}`, label: `Extra ${i}`, seats: 2, area: 'Indoor', gridX: i, gridY: 3, isActive: true });
    expect(() => db.saveTable({ code: 'X99', label: 'One too many', seats: 2, area: 'Indoor', gridX: 0, gridY: 4, isActive: true }))
      .toThrowError(/plan allows 15 tables/);
  });

  it('onboards a restaurant with its owner, ready to sign in', () => {
    const t = db.createTenant({
      slug: 'green-leaf', name: 'Green Leaf', plan: 'Starter', ownerEmail: 'owner@greenleaf.test', ownerName: 'Ana',
      ownerPassword: 'long-enough', timeZoneId: 'Asia/Kolkata', currency: 'inr', withSampleData: false,
    });
    const session = db.login('owner@greenleaf.test', 'long-enough');
    expect(session.tenant?.id).toBe(t.id);
    expect(session.user.role).toBe('Admin');
    db.use(t.id);
    expect(db.tables()).toEqual([]);
    expect(db.settings().currency).toBe('INR');
  });

  it('rejects taken and reserved addresses with field messages', () => {
    const base = { name: 'X', plan: 'Starter' as const, ownerEmail: 'a@b.test', ownerName: 'A', ownerPassword: 'long-enough', timeZoneId: 'UTC', currency: 'INR', withSampleData: false };
    expect(() => db.createTenant({ ...base, slug: 'ember-oak' })).toThrowError(/already taken/);
    try {
      db.createTenant({ ...base, slug: 'admin' });
      throw new Error('expected a validation problem');
    } catch (e) {
      expect((e as MockProblem).fields?.['slug']?.[0]).toMatch(/reserved/);
    }
  });
});

describe('MockDb QR keys', () => {
  let db: MockDb;

  beforeEach(() => {
    localStorage.clear();
    db = TestBed.inject(MockDb);
    db.reset();
    db.useSlug('ember-oak');
  });

  it('does not open a table from its guessable code', () => {
    expect(() => db.publicTable('T2')).toThrowError(/isn't valid/);
    expect(db.publicTable(key('T2')).label).toBe('Table 2');
  });

  it('hides names and notes from the guest order list', () => {
    const item = db.items().find((i) => i.name === 'Kokum cooler')!;
    db.placeQrOrder(key('T2'), { customerName: 'Asha', notes: 'Window seat', lines: [{ menuItemId: item.id, quantity: 1, modifierOptionIds: [], notes: 'no ice' }] });
    const [guestView] = db.publicTableOrders(key('T2'));
    expect(guestView.customerName).toBeNull();
    expect(guestView.notes).toBeNull();
    expect(guestView.items[0].notes).toBeNull();
  });

  it('caps the size of orders from the table', () => {
    const item = db.items().find((i) => i.name === 'Kokum cooler')!;
    expect(() => db.placeQrOrder(key('T2'), { customerName: null, notes: null, lines: [{ menuItemId: item.id, quantity: 11, modifierOptionIds: [], notes: null }] }))
      .toThrowError(/at most 10/);
  });

  it('retires the old link when the key is rotated', () => {
    const table = db.tables().find((t) => t.code === 'T2')!;
    const rotated = db.rotateQrKey(table.id);
    expect(rotated.qrKey).not.toBe(key('T2'));
    expect(() => db.publicTable(key('T2'))).toThrowError(/isn't valid/);
    expect(db.publicTable(rotated.qrKey).label).toBe('Table 2');
  });
});
