import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import {
  Bill, Category, CreateReservation, CreateStaffUser, CreateTenant, Dashboard, LoginResponse, SalesRange, MenuItem, ModifierGroup, Offer, Order,
  OrderItem, OrderLine, OrderStatus, OrderType, PagedResult, PublicMenu, PublicTable, Reservation, ReservationStatus, SaveCategory,
  SaveMenuItem, SaveOffer, SaveTable, Settings, StaffUser, Table, TableDetail, TableSession, Tenant, TenantPlan, UpdateSubscription,
} from '@shared/models';
import { storage } from '@core/storage/storage';
import { demoQrKey, randomQrKey } from './demo-keys';
import type { RealtimeEvent } from '@core/realtime/realtime.service';

/** Thrown by mock handlers; the interceptor turns it into an HTTP problem response like the real API. */
export class MockProblem extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code = 'Mock.Error',
    /** Per-field messages for 400 validation problems, like ASP.NET's ValidationProblem. */
    readonly fields?: Record<string, string[]>,
  ) {
    super(message);
  }
}

/** One restaurant's data. */
interface State {
  settings: Settings;
  categories: Category[];
  items: MenuItem[];
  tables: Table[];
  sessions: TableSession[];
  orders: Order[];
  reservations: Reservation[];
  offers: Offer[];
  nextOrderNumber: number;
}

type StaffRecord = StaffUser & { password: string; tenantId: string | null };

/** The whole platform: restaurants, everyone who can sign in, and each restaurant's data. */
interface Store {
  tenants: Tenant[];
  staff: StaffRecord[];
  data: Record<string, State>;
}

/** Event for the staff screens of one restaurant (null = every screen should resync). */
export interface MockEvent {
  tenantId: string | null;
  event: RealtimeEvent;
}

const KEY = 'rcms.mock-db.v2';
const PASSWORD = 'ChangeMe!123';
const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const RESERVED = ['admin', 'api', 'login', 'platform', 'hubs', 'hangfire', 'health', 'www', 'app'];
export const PLAN_LIMITS: Record<TenantPlan, { tables: number; staff: number }> = {
  Starter: { tables: 15, staff: 5 },
  Growth: { tables: 60, staff: 25 },
  Enterprise: { tables: Number.MAX_SAFE_INTEGER, staff: Number.MAX_SAFE_INTEGER },
};
const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
/** "yyyy-MM-dd" for a date in local time (toISOString would shift it to UTC and can land on the day before). */
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  Pending: ['Accepted', 'Preparing', 'Cancelled'],
  Accepted: ['Preparing', 'Cancelled'],
  Preparing: ['Ready', 'Cancelled'],
  Ready: ['Served', 'Cancelled'],
  Served: ['Completed'],
  Completed: [],
  Cancelled: [],
};
const OPEN: OrderStatus[] = ['Pending', 'Accepted', 'Preparing', 'Ready'];

/**
 * In-browser stand-in for the .NET API, implementing the same business rules
 * (tenancy, plan limits, sessions, totals, status flow, availability windows). Data is kept in localStorage so a
 * QR order placed in one tab shows up live on the floor plan in another.
 *
 * Like the real API, every call works on one restaurant: the interceptor selects it with `use()` from the
 * staff token or the /public/{tenant} URL before calling a handler.
 */
@Injectable({ providedIn: 'root' })
export class MockDb {
  private store: Store = this.load();
  private tenantId: string | null = null;
  private readonly subject = new Subject<MockEvent>();
  readonly events$ = this.subject.asObservable();

  constructor() {
    globalThis.addEventListener?.('storage', (e: StorageEvent) => {
      if (e.key !== KEY) return;
      this.store = this.load();
      this.subject.next({ tenantId: null, event: { type: 'sync' } });
    });
  }

  reset() {
    storage.remove(KEY);
    this.store = this.seed();
    this.save();
  }

  // ---------------- tenancy ----------------
  /** Works as the given restaurant for the following calls. */
  use(tenantId: string) {
    if (!this.store.data[tenantId]) throw new MockProblem(404, 'This restaurant could not be found.', 'Tenant.NotFound');
    this.tenantId = tenantId;
  }

  /** Resolves /public/{slug}: unknown restaurants are 404, suspended ones 403 — before any handler runs. */
  useSlug(slug: string) {
    const t = this.store.tenants.find((x) => x.slug === slug.toLowerCase());
    if (!t) throw new MockProblem(404, 'This restaurant could not be found.', 'Tenant.NotFound');
    if (t.status === 'Suspended') throw new MockProblem(403, 'This restaurant is not available right now.', 'Tenant.Suspended');
    this.use(t.id);
  }

  /** The signed-in user behind a mock token ("mock.{userId}"), or null if the token is not valid. */
  userForToken(token: string | null): StaffRecord | null {
    const userId = token?.replace(/^Bearer mock\./, '') ?? '';
    return this.store.staff.find((u) => u.id === userId && u.isActive) ?? null;
  }

  private get state(): State {
    if (!this.tenantId) throw new MockProblem(500, 'No restaurant selected for this request.');
    return this.store.data[this.tenantId];
  }

  private get tenant(): Tenant {
    return this.store.tenants.find((t) => t.id === this.tenantId)!;
  }

  // ---------------- auth & staff ----------------
  login(email: string, password: string): LoginResponse {
    const user = this.store.staff.find((u) => u.email === email.trim().toLowerCase());
    if (!user || user.password !== password || !user.isActive) throw new MockProblem(401, 'Invalid email or password.', 'Auth.Unauthorized');
    const tenant = user.tenantId ? this.store.tenants.find((t) => t.id === user.tenantId) ?? null : null;
    if (tenant?.status === 'Suspended') throw new MockProblem(403, 'This restaurant has been suspended. Contact support.', 'Tenant.Suspended');
    return {
      token: `mock.${user.id}`,
      expiresAt: new Date(Date.now() + 12 * 3600_000).toISOString(),
      user: staffDto(user),
      tenant: tenant ? { id: tenant.id, slug: tenant.slug, name: tenant.name } : null,
    };
  }

  staff(): StaffUser[] {
    return this.store.staff.filter((u) => u.tenantId === this.tenantId).map(staffDto);
  }

  createStaff(body: CreateStaffUser): StaffUser {
    if (this.staff().length >= PLAN_LIMITS[this.tenant.plan].staff)
      throw new MockProblem(409, `Your plan allows ${PLAN_LIMITS[this.tenant.plan].staff} staff accounts. Upgrade to add more.`, 'Plan.StaffLimit');
    if (body.role === 'PlatformAdmin') throw new MockProblem(400, 'Choose a restaurant role.');
    const user = this.addUser(this.tenantId, body.email, body.fullName, body.role, body.password);
    return this.commit(() => staffDto(user));
  }

  // ---------------- platform ----------------
  tenants(): Tenant[] {
    return [...this.store.tenants].sort((a, b) => a.name.localeCompare(b.name));
  }

  createTenant(body: CreateTenant): Tenant {
    const slug = (body.slug ?? '').trim().toLowerCase();
    const fields: Record<string, string[]> = {};
    if (!body.name?.trim()) fields['name'] = ['Name is required.'];
    if (!SLUG.test(slug)) fields['slug'] = ['Use 3–40 lower-case letters, numbers and dashes.'];
    else if (RESERVED.includes(slug)) fields['slug'] = [`'${slug}' is reserved. Choose another address.`];
    if (!/^\S+@\S+\.\S+$/.test(body.ownerEmail ?? '')) fields['ownerEmail'] = ['Enter a valid email.'];
    if ((body.ownerPassword ?? '').length < 8) fields['ownerPassword'] = ['Use at least 8 characters.'];
    if (Object.keys(fields).length) throw new MockProblem(400, Object.values(fields)[0][0], 'Validation', fields);
    if (this.store.tenants.some((t) => t.slug === slug)) throw new MockProblem(409, `The address '${slug}' is already taken.`, 'Tenant.SlugTaken');
    if (this.store.staff.some((u) => u.email === body.ownerEmail.trim().toLowerCase()))
      throw new MockProblem(409, 'An account with this email already exists.', 'Staff.DuplicateEmail');

    const tenant: Tenant = { id: id(), slug, name: body.name.trim(), plan: body.plan, status: 'Active', createdAt: now() };
    this.store.tenants.push(tenant);
    this.store.data[tenant.id] = restaurant({
      slug: tenant.slug, name: tenant.name, tagline: null, currency: (body.currency || 'INR').toUpperCase(), timeZoneId: body.timeZoneId || 'Asia/Kolkata',
      palette: 'navy-pink', sample: body.withSampleData, address: null, phone: null, openingHours: null,
    });
    this.addUser(tenant.id, body.ownerEmail, body.ownerName, 'Admin', body.ownerPassword);
    return this.commit(() => tenant);
  }

  updateSubscription(tenantId: string, body: UpdateSubscription): Tenant {
    const t = this.find(this.store.tenants, tenantId, 'Tenant');
    Object.assign(t, { plan: body.plan, status: body.status });
    return this.commit(() => t);
  }

  private addUser(tenantId: string | null, email: string, fullName: string, role: StaffRecord['role'], password: string) {
    const normalized = email.trim().toLowerCase();
    if (this.store.staff.some((u) => u.email === normalized)) throw new MockProblem(409, 'An account with this email already exists.', 'Staff.DuplicateEmail');
    const user: StaffRecord = { id: id(), email: normalized, fullName: fullName.trim(), role, isActive: true, password, tenantId };
    this.store.staff.push(user);
    return user;
  }

  // ---------------- menu ----------------
  categories(): Category[] {
    return [...this.state.categories]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((c) => ({ ...c, itemCount: this.state.items.filter((i) => i.categoryId === c.id).length }));
  }

  saveCategory(body: SaveCategory, existingId?: string): Category {
    if (!body.name?.trim()) throw new MockProblem(400, 'Category name is required.');
    if (!!body.availableFrom !== !!body.availableUntil)
      throw new MockProblem(400, "Set both 'available from' and 'available until', or neither.");
    if (this.state.categories.some((c) => c.id !== existingId && c.name.toLowerCase() === body.name.trim().toLowerCase()))
      throw new MockProblem(409, `A category named '${body.name.trim()}' already exists.`);
    const fields = {
      name: body.name.trim(),
      description: body.description?.trim() || null,
      isActive: body.isActive,
      availableFrom: normTime(body.availableFrom),
      availableUntil: normTime(body.availableUntil),
    };
    if (existingId) {
      const c = this.find(this.state.categories, existingId, 'Category');
      Object.assign(c, fields);
      return this.commit(() => this.categories().find((x) => x.id === c.id)!);
    }
    const c: Category = { id: id(), sortOrder: this.state.categories.length, itemCount: 0, ...fields };
    this.state.categories.push(c);
    return this.commit(() => c);
  }

  deleteCategory(categoryId: string) {
    if (this.state.items.some((i) => i.categoryId === categoryId))
      throw new MockProblem(409, "Move or delete this category's items first.");
    this.state.categories = this.state.categories.filter((c) => c.id !== categoryId);
    this.commit();
  }

  reorderCategories(ids: string[]) {
    if (ids.length !== this.state.categories.length) throw new MockProblem(400, 'The reorder list must contain every category exactly once.');
    ids.forEach((cid, i) => (this.find(this.state.categories, cid, 'Category').sortOrder = i));
    this.commit();
  }

  items(categoryId?: string | null, search?: string | null): MenuItem[] {
    const q = search?.trim().toLowerCase();
    return this.state.items
      .filter((i) => !categoryId || i.categoryId === categoryId)
      .filter((i) => !q || i.name.toLowerCase().includes(q) || (i.description ?? '').toLowerCase().includes(q))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }

  saveItem(body: SaveMenuItem, existingId?: string): MenuItem {
    if (!this.state.categories.some((c) => c.id === body.categoryId)) throw new MockProblem(400, 'Choose a category.');
    if (!body.name?.trim()) throw new MockProblem(400, 'Item name is required.');
    if (!(body.price >= 0)) throw new MockProblem(400, 'Price cannot be negative.');
    if (body.prepMinutes < 0 || body.prepMinutes > 240) throw new MockProblem(400, 'Prep time must be between 0 and 240 minutes.');
    for (const g of body.modifierGroups ?? []) {
      if (!g.name?.trim()) throw new MockProblem(400, 'Every modifier group needs a name.');
      if (!g.options?.length) throw new MockProblem(400, `'${g.name}' needs at least one option.`);
      if (g.minSelect < 0 || g.maxSelect < 1 || g.minSelect > g.maxSelect)
        throw new MockProblem(400, `'${g.name}': min must be ≤ max and max at least 1.`);
      if (g.maxSelect > g.options.length) throw new MockProblem(400, `'${g.name}': max selections exceeds number of options.`);
      if (g.options.some((o) => !o.name?.trim())) throw new MockProblem(400, `Every option in '${g.name}' needs a name.`);
    }
    const groups: ModifierGroup[] = (body.modifierGroups ?? []).map((g) => ({
      ...g,
      id: realId(g.id),
      options: g.options.map((o) => ({ ...o, id: realId(o.id), priceDelta: Number(o.priceDelta) || 0 })),
    }));
    const fields = {
      categoryId: body.categoryId,
      name: body.name.trim(),
      description: body.description?.trim() || null,
      price: round(Number(body.price)),
      prepMinutes: Number(body.prepMinutes),
      tags: [...new Set(body.tags ?? [])],
      imageUrl: body.imageUrl?.trim() || null,
      calories: body.calories ?? null,
      modifierGroups: groups,
      isActive: body.isActive,
    };
    if (existingId) {
      const item = this.find(this.state.items, existingId, 'Menu item');
      Object.assign(item, fields);
      return this.commit(() => item);
    }
    const siblings = this.state.items.filter((i) => i.categoryId === body.categoryId);
    const item: MenuItem = { id: id(), sortOrder: siblings.length, isAvailable: true, ...fields };
    this.state.items.push(item);
    return this.commit(() => item);
  }

  setAvailability(itemId: string, isAvailable: boolean) {
    const item = this.find(this.state.items, itemId, 'Menu item');
    item.isAvailable = isAvailable;
    return this.commit(() => item);
  }

  deleteItem(itemId: string) {
    this.state.items = this.state.items.filter((i) => i.id !== itemId);
    this.commit();
  }

  publicMenu(): PublicMenu {
    const s = this.state.settings;
    return {
      restaurantName: s.name,
      tagline: s.tagline,
      currency: s.currency,
      liveOffers: this.liveOffers(),
      address: s.address,
      phone: s.phone,
      openingHours: s.openingHours,
      palette: s.palette ?? 'navy-pink',
      categories: this.categories()
        .filter((c) => c.isActive)
        .map((c) => ({
          id: c.id,
          name: c.name,
          description: c.description,
          servingNow: servingNow(c),
          availableFrom: c.availableFrom,
          availableUntil: c.availableUntil,
          items: this.items(c.id).filter((i) => i.isActive),
        }))
        .filter((c) => c.items.length > 0),
    };
  }

  // ---------------- tables ----------------
  tables(): Table[] {
    return [...this.state.tables]
      .sort((a, b) => a.area.localeCompare(b.area) || a.gridY - b.gridY || a.gridX - b.gridX)
      .map((t) => this.tableDto(t));
  }

  tableDetail(tableId: string): TableDetail {
    const t = this.find(this.state.tables, tableId, 'Table');
    const session = t.currentSessionId ? this.state.sessions.find((s) => s.id === t.currentSessionId) ?? null : null;
    if (!session) return { table: this.tableDto(t), session: null, orders: [], bill: null };
    const orders = this.sessionOrders(session.id);
    return { table: this.tableDto(t), session, orders: [...orders].reverse(), bill: bill(orders) };
  }

  saveTable(body: SaveTable, existingId?: string): Table {
    const code = (body.code ?? '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{1,12}$/.test(code)) throw new MockProblem(400, 'Table code must be 1–12 letters, numbers or dashes.');
    if (!body.label?.trim()) throw new MockProblem(400, 'Table label is required.');
    if (body.seats < 1 || body.seats > 40) throw new MockProblem(400, 'Seats must be between 1 and 40.');
    if (this.state.tables.some((t) => t.code === code && t.id !== existingId))
      throw new MockProblem(409, `Table code '${code}' is already used.`);
    const fields = { code, label: body.label.trim(), seats: +body.seats, area: body.area?.trim() || 'Indoor', gridX: +body.gridX, gridY: +body.gridY, isActive: body.isActive };
    if (existingId) {
      const t = this.find(this.state.tables, existingId, 'Table');
      if (!fields.isActive && t.status === 'Occupied') throw new MockProblem(409, 'Close the current session before deactivating this table.');
      Object.assign(t, fields);
      return this.commit(() => this.tableDto(t), { type: 'sync' });
    }
    const limit = PLAN_LIMITS[this.tenant.plan].tables;
    if (this.state.tables.length >= limit) throw new MockProblem(409, `Your plan allows ${limit} tables. Upgrade to add more.`, 'Plan.TableLimit');
    const t: Table = { id: id(), qrKey: randomQrKey(), status: 'Free', currentSessionId: null, openOrderCount: 0, runningTotal: 0, seatedAt: null, guests: null, ...fields };
    this.state.tables.push(t);
    return this.commit(() => this.tableDto(t), { type: 'sync' });
  }

  deleteTable(tableId: string) {
    const t = this.find(this.state.tables, tableId, 'Table');
    if (t.currentSessionId) throw new MockProblem(409, "Close the table's current session before deleting it.");
    this.state.tables = this.state.tables.filter((x) => x.id !== tableId);
    this.commit(undefined, { type: 'sync' });
  }

  openTable(tableId: string, guests: number, waiterName: string | null) {
    const t = this.find(this.state.tables, tableId, 'Table');
    this.openSession(t, guests, waiterName);
    return this.commit(() => this.tableDetail(t.id), { type: 'sync' });
  }

  closeTable(tableId: string): TableDetail {
    const t = this.find(this.state.tables, tableId, 'Table');
    const session = this.state.sessions.find((s) => s.id === t.currentSessionId);
    if (!session) throw new MockProblem(409, `${t.label} has no open session.`);
    const orders = this.sessionOrders(session.id);
    if (orders.some((o) => OPEN.includes(o.status))) throw new MockProblem(409, 'Serve or cancel all orders before closing the bill.', 'Table.UnfinishedOrders');
    for (const o of orders) if (o.status === 'Served') Object.assign(o, { status: 'Completed', completedAt: now() });
    session.closedAt = now();
    Object.assign(t, { status: 'Cleaning', currentSessionId: null });
    return this.commit(() => ({ table: this.tableDto(t), session, orders: [...orders].reverse(), bill: bill(orders) }), { type: 'sync' });
  }

  markClean(tableId: string) {
    const t = this.find(this.state.tables, tableId, 'Table');
    if (t.status !== 'Cleaning') throw new MockProblem(409, `${t.label} is not waiting for cleaning.`);
    t.status = 'Free';
    return this.commit(() => this.tableDto(t), { type: 'sync' });
  }

  publicTable(key: string): PublicTable {
    const t = this.byQrKey(key);
    const s = this.state.settings;
    const blocked = !t.isActive ? `${t.label} is not in service.` : t.status === 'Cleaning' ? `${t.label} is being cleaned. Please ask a staff member.` : null;
    return {
      code: t.code,
      label: t.label,
      restaurantName: s.name,
      currency: s.currency,
      qrOrderingEnabled: s.qrOrderingEnabled,
      canOrder: s.qrOrderingEnabled && !blocked,
      message: !s.qrOrderingEnabled ? 'Ordering from the table is off right now — a staff member will take your order.' : blocked,
    };
  }

  publicTableOrders(key: string): Order[] {
    const t = this.byQrKey(key);
    return t.currentSessionId ? [...this.sessionOrders(t.currentSessionId)].reverse().map(forGuest) : [];
  }

  // ---------------- orders ----------------
  orders(filter: { status?: string; tableId?: string; activeOnly?: string; from?: string; to?: string; page?: string; pageSize?: string }): PagedResult<Order> {
    const from = filter.from ? Date.parse(filter.from) : null;
    const to = filter.to ? Date.parse(filter.to) : null;
    const all = this.state.orders
      .filter((o) => !filter.status || o.status === filter.status)
      .filter((o) => !filter.tableId || o.tableId === filter.tableId)
      .filter((o) => filter.activeOnly !== 'true' || OPEN.includes(o.status))
      .filter((o) => (from === null || Date.parse(o.placedAt) >= from) && (to === null || Date.parse(o.placedAt) < to))
      .sort((a, b) => b.placedAt.localeCompare(a.placedAt));
    const page = Math.max(1, Number(filter.page) || 1);
    const pageSize = Math.min(200, Math.max(1, Number(filter.pageSize) || 50));
    const totalPages = Math.ceil(all.length / pageSize);
    return { items: all.slice((page - 1) * pageSize, page * pageSize), page, pageSize, totalCount: all.length, totalPages, hasNext: page < totalPages };
  }

  placeQrOrder(key: string, body: { customerName: string | null; notes: string | null; lines: OrderLine[] }) {
    if (!this.state.settings.qrOrderingEnabled)
      throw new MockProblem(409, 'Ordering from the table is turned off right now. Please ask a staff member.', 'Qr.Disabled');
    const t = this.byQrKey(key);
    // Same caps as the API: guests can't be asked who they are.
    if ((body.lines?.length ?? 0) > 20) throw new MockProblem(400, 'An order from the table can have at most 20 lines. Ask staff for bigger orders.');
    if (body.lines?.some((l) => l.quantity > 10)) throw new MockProblem(400, 'Order at most 10 of each item from the table.');
    return forGuest(this.place('QrDineIn', t, 1, body.customerName, body.notes, body.lines, 'Pending'));
  }

  placeStaffOrder(body: { type: OrderType; tableId: string | null; customerName: string | null; notes: string | null; lines: OrderLine[]; guests?: number | null }) {
    if (body.type === 'QrDineIn') throw new MockProblem(400, "QR orders are placed from the table's QR page.");
    const t = body.type === 'DineIn' ? (body.tableId ? this.find(this.state.tables, body.tableId, 'Table') : null) : null;
    if (body.type === 'DineIn' && !t) throw new MockProblem(400, 'Choose a table for dine-in orders.');
    return this.place(body.type, t, body.guests ?? 1, body.customerName, body.notes, body.lines, 'Accepted');
  }

  changeOrderStatus(orderId: string, status: OrderStatus, reason: string | null) {
    const o = this.find(this.state.orders, orderId, 'Order');
    if (o.status !== status) {
      if (!TRANSITIONS[o.status].includes(status)) throw new MockProblem(409, `Order #${o.number} cannot move from ${o.status} to ${status}.`, 'Order.InvalidTransition');
      if (status === 'Cancelled' && !reason?.trim()) throw new MockProblem(400, 'Give a reason for cancelling.');
      const t = now();
      o.status = status;
      if (status === 'Accepted') o.acceptedAt = t;
      if (status === 'Preparing') { o.preparingAt = t; o.acceptedAt ??= t; }
      if (status === 'Ready') { o.readyAt = t; o.isDelayed = false; }
      if (status === 'Served') o.servedAt = t;
      if (status === 'Completed') o.completedAt = t;
      if (status === 'Cancelled') { o.cancelledAt = t; o.cancelReason = reason!.trim(); o.isDelayed = false; }
    }
    return this.commit(() => o, { type: 'orderUpdated', order: o });
  }

  private place(type: OrderType, table: Table | null, guests: number, customerName: string | null, notes: string | null,
    lines: OrderLine[], initial: OrderStatus): Order {
    if (!lines?.length) throw new MockProblem(400, 'Add at least one item to the order.');
    if (type === 'Takeaway' && !customerName?.trim()) throw new MockProblem(400, 'Takeaway orders need a customer name.');
    const items: OrderItem[] = lines.map((line) => {
      const mi = this.state.items.find((i) => i.id === line.menuItemId);
      const cat = mi && this.state.categories.find((c) => c.id === mi.categoryId);
      if (!mi || !cat) throw new MockProblem(400, 'One of the items is no longer on the menu.');
      if (!mi.isActive || !mi.isAvailable) throw new MockProblem(409, `'${mi.name}' is not available right now.`, 'MenuItem.Unavailable');
      if (!servingNow(cat)) throw new MockProblem(409, `'${mi.name}' is not served at this time.`, 'MenuItem.OutOfHours');
      if (line.quantity < 1 || line.quantity > 50) throw new MockProblem(400, 'Quantity must be between 1 and 50.');
      const chosen = mi.modifierGroups.flatMap((g) => {
        const picked = g.options.filter((o) => line.modifierOptionIds?.includes(o.id));
        if (picked.length < g.minSelect) throw new MockProblem(400, `Choose at least ${g.minSelect} for '${g.name}'.`);
        if (picked.length > g.maxSelect) throw new MockProblem(400, `Choose at most ${g.maxSelect} for '${g.name}'.`);
        return picked;
      });
      const unit = mi.price + chosen.reduce((s, o) => s + o.priceDelta, 0);
      return {
        id: id(), menuItemId: mi.id, name: mi.name, unitPrice: mi.price, quantity: line.quantity,
        notes: line.notes?.trim() || null, modifiers: chosen.map((o) => ({ name: o.name, priceDelta: o.priceDelta })),
        lineTotal: round(unit * line.quantity),
        prepMinutes: mi.prepMinutes,
      } as OrderItem & { prepMinutes: number };
    });

    let sessionId: string | null = null;
    if (table) {
      if (!table.isActive) throw new MockProblem(409, `${table.label} is not in service.`);
      if (table.status === 'Cleaning') throw new MockProblem(409, `${table.label} is being cleaned. Please ask a staff member.`, 'Table.Cleaning');
      sessionId = table.currentSessionId ?? this.openSession(table, guests, null).id;
    }

    const s = this.state.settings;
    const discountPercent = Math.max(0, ...this.liveOffers().map((o) => o.discountPercent));
    const subtotal = round(items.reduce((a, i) => a + i.lineTotal, 0));
    const discountAmount = round((subtotal * discountPercent) / 100);
    const after = subtotal - discountAmount;
    const serviceChargeAmount = type === 'Takeaway' ? 0 : round((after * s.serviceChargePercent) / 100);
    const taxAmount = round(((after + serviceChargeAmount) * s.taxPercent) / 100);
    const t = now();
    const order: Order = {
      id: id(), number: this.state.nextOrderNumber++, type, status: initial,
      tableId: table?.id ?? null, tableLabel: table?.label ?? null, tableSessionId: sessionId,
      customerName: customerName?.trim() || null, notes: notes?.trim() || null, items,
      subtotal, discountPercent, discountAmount, serviceChargeAmount, taxAmount,
      total: round(after + serviceChargeAmount + taxAmount),
      expectedPrepMinutes: Math.max(...items.map((i) => (i as OrderItem & { prepMinutes: number }).prepMinutes)),
      isDelayed: false, placedAt: t, acceptedAt: initial === 'Accepted' ? t : null,
      preparingAt: null, readyAt: null, servedAt: null, completedAt: null, cancelledAt: null, cancelReason: null,
    };
    this.state.orders.push(order);
    return this.commit(() => order, { type: 'orderCreated', order });
  }

  // ---------------- reservations ----------------
  reservations(from?: string | null, to?: string | null, status?: string | null): Reservation[] {
    return this.state.reservations
      .filter((r) => (!from || r.reservedFor >= new Date(from).toISOString()) && (!to || r.reservedFor < new Date(to).toISOString()))
      .filter((r) => !status || r.status === status)
      .sort((a, b) => a.reservedFor.localeCompare(b.reservedFor))
      .map((r) => ({ ...r, tableLabel: this.state.tables.find((t) => t.id === r.tableId)?.label ?? null }));
  }

  createReservation(body: CreateReservation): Reservation {
    if (!body.guestName?.trim()) throw new MockProblem(400, 'Guest name is required.');
    if ((body.phone ?? '').replace(/\D/g, '').length < 7) throw new MockProblem(400, 'Enter a valid phone number.');
    if (body.email && !/^\S+@\S+\.\S+$/.test(body.email)) throw new MockProblem(400, 'Enter a valid email address.');
    if (body.partySize < 1 || body.partySize > 30) throw new MockProblem(400, 'Party size must be between 1 and 30.');
    const at = new Date(body.reservedFor);
    if (isNaN(at.getTime()) || at.getTime() <= Date.now() + 15 * 60000) throw new MockProblem(400, 'Reservations must be at least 15 minutes ahead.');
    const r: Reservation = {
      id: id(), guestName: body.guestName.trim(), phone: body.phone.trim(), email: body.email?.trim() || null,
      partySize: +body.partySize, reservedFor: at.toISOString(), notes: body.notes?.trim() || null,
      status: 'Requested', tableId: null, tableLabel: null, createdAt: now(),
    };
    this.state.reservations.push(r);
    return this.commit(() => r, { type: 'sync' });
  }

  changeReservationStatus(resId: string, status: ReservationStatus, tableId: string | null) {
    const r = this.find(this.state.reservations, resId, 'Reservation');
    const table = tableId ? this.find(this.state.tables, tableId, 'Table') : null;
    if (table && table.seats < r.partySize) throw new MockProblem(400, `${table.label} seats ${table.seats}, party is ${r.partySize}.`);
    const fail = () => { throw new MockProblem(409, `A ${r.status} reservation cannot be ${status.toLowerCase()}.`); };
    switch (status) {
      case 'Confirmed':
        if (!['Requested', 'Confirmed'].includes(r.status)) fail();
        r.tableId = table?.id ?? r.tableId;
        if (table && table.status === 'Free' && new Date(r.reservedFor).getTime() - Date.now() <= 2 * 3600_000) table.status = 'Reserved';
        break;
      case 'Seated': {
        if (!['Requested', 'Confirmed'].includes(r.status)) fail();
        const t = table ?? this.state.tables.find((x) => x.id === r.tableId);
        if (t && !t.currentSessionId) this.openSession(t, r.partySize, null);
        break;
      }
      case 'Completed':
        if (r.status !== 'Seated') fail();
        break;
      case 'Cancelled':
      case 'NoShow': {
        if (['Completed', 'Cancelled', 'NoShow', 'Seated'].includes(r.status)) fail();
        if (status === 'NoShow' && Date.now() < new Date(r.reservedFor).getTime() + 20 * 60000)
          throw new MockProblem(409, 'A no-show can only be recorded 20 minutes after the booking time.');
        const t = this.state.tables.find((x) => x.id === r.tableId);
        if (t?.status === 'Reserved') t.status = 'Free';
        break;
      }
    }
    r.status = status;
    return this.commit(() => ({ ...r, tableLabel: this.state.tables.find((t) => t.id === r.tableId)?.label ?? null }), { type: 'sync' });
  }

  // ---------------- offers / settings / dashboard ----------------
  offers(): Offer[] {
    const t = Date.now();
    return [...this.state.offers]
      .map((o) => ({ ...o, isLive: o.isEnabled && t >= Date.parse(o.startsAt) && t < Date.parse(o.endsAt) }))
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  }

  saveOffer(body: SaveOffer, existingId?: string): Offer {
    if (!body.title?.trim()) throw new MockProblem(400, 'Offer title is required.');
    if (!(body.discountPercent > 0 && body.discountPercent <= 90)) throw new MockProblem(400, 'Discount must be between 0 and 90%.');
    if (Date.parse(body.endsAt) <= Date.parse(body.startsAt)) throw new MockProblem(400, 'Offer must end after it starts.');
    const fields = {
      title: body.title.trim(), description: body.description?.trim() || null, discountPercent: +body.discountPercent,
      startsAt: new Date(body.startsAt).toISOString(), endsAt: new Date(body.endsAt).toISOString(), isEnabled: body.isEnabled,
    };
    if (existingId) Object.assign(this.find(this.state.offers, existingId, 'Offer'), fields);
    else this.state.offers.push({ id: id(), isLive: false, ...fields });
    const saved = existingId ?? this.state.offers.at(-1)!.id;
    return this.commit(() => this.offers().find((o) => o.id === saved)!);
  }

  deleteOffer(offerId: string) {
    this.state.offers = this.state.offers.filter((o) => o.id !== offerId);
    this.commit();
  }

  settings(): Settings {
    return { ...this.state.settings, palette: this.state.settings.palette ?? 'navy-pink' };
  }

  updateSettings(body: Settings) {
    if (!body.name?.trim()) throw new MockProblem(400, 'Restaurant name is required.');
    if (!/^[A-Za-z]{3}$/.test(body.currency ?? '')) throw new MockProblem(400, 'Use a 3-letter currency code, e.g. INR.');
    if (body.taxPercent < 0 || body.taxPercent > 50) throw new MockProblem(400, 'Tax must be between 0 and 50%.');
    if (body.serviceChargePercent < 0 || body.serviceChargePercent > 30) throw new MockProblem(400, 'Service charge must be between 0 and 30%.');
    if (body.palette && !['navy-pink', 'charcoal-blue', 'cream-orange'].includes(body.palette))
      throw new MockProblem(400, `Unknown palette '${body.palette}'.`);
    this.state.settings = { ...body, currency: body.currency.toUpperCase(), palette: body.palette ?? this.state.settings.palette ?? 'navy-pink' };
    return this.commit(() => this.settings());
  }

  dashboard(): Dashboard {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const today = this.state.orders.filter((o) => Date.parse(o.placedAt) >= start.getTime());
    const billable = today.filter((o) => o.status !== 'Cancelled');
    const revenue = round(billable.reduce((s, o) => s + o.total, 0));
    const active = this.state.orders.filter((o) => OPEN.includes(o.status));
    const counts = new Map<string, { quantity: number; revenue: number }>();
    for (const i of billable.flatMap((o) => o.items)) {
      const c = counts.get(i.name) ?? { quantity: 0, revenue: 0 };
      counts.set(i.name, { quantity: c.quantity + i.quantity, revenue: c.revenue + i.lineTotal });
    }
    const hours = new Map<number, { orders: number; revenue: number }>();
    for (const o of billable) {
      const h = new Date(o.placedAt).getHours();
      const c = hours.get(h) ?? { orders: 0, revenue: 0 };
      hours.set(h, { orders: c.orders + 1, revenue: c.revenue + o.total });
    }
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(d.getDate() - (6 - i));
      return i === 6 ? { date: localDay(d), orders: billable.length, revenue } : this.demoDay(d, 6 - i);
    });
    const resStart = start.toISOString();
    const resEnd = new Date(start.getTime() + 86400000).toISOString();
    return {
      revenueToday: revenue,
      ordersToday: billable.length,
      averageTicket: billable.length ? round(revenue / billable.length) : 0,
      activeOrders: active.length,
      delayedOrders: active.filter((o) => this.isLate(o)).length,
      tablesOccupied: this.state.tables.filter((t) => t.isActive && t.status === 'Occupied').length,
      tablesTotal: this.state.tables.filter((t) => t.isActive).length,
      reservationsToday: this.state.reservations.filter((r) => r.reservedFor >= resStart && r.reservedFor < resEnd && r.status !== 'Cancelled').length,
      topItems: [...counts.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.quantity - a.quantity).slice(0, 5),
      ordersByHour: [...hours.entries()].map(([hour, v]) => ({ hour, ...v })).sort((a, b) => a.hour - b.hour),
      last7Days,
    };
  }

  /** Mirrors GET /dashboard/sales: past days from demo snapshots, today counted live. */
  salesRange(days: number): SalesRange {
    if (!Number.isInteger(days) || days < 1 || days > 90) {
      throw new MockProblem(400, 'Days must be between 1 and 90.', 'Validation', { days: ['Days must be between 1 and 90.'] });
    }
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const today = this.state.orders.filter((o) => Date.parse(o.placedAt) >= start.getTime() && o.status !== 'Cancelled');
    const dayAt = (ago: number) => {
      const d = new Date(start);
      d.setDate(d.getDate() - ago);
      return d;
    };
    const daily = Array.from({ length: days }, (_, i) => {
      const ago = days - 1 - i;
      return ago === 0
        ? { date: localDay(start), orders: today.length, revenue: round(today.reduce((s, o) => s + o.total, 0)) }
        : this.demoDay(dayAt(ago), ago);
    });
    const previous = Array.from({ length: days }, (_, i) => this.demoDay(dayAt(days + i), days + i));
    const revenue = round(daily.reduce((s, p) => s + p.revenue, 0));
    const orders = daily.reduce((s, p) => s + p.orders, 0);
    // Today's real sellers, topped up with the demo menu's usual favourites for the earlier days.
    const counts = new Map<string, { quantity: number; revenue: number }>();
    for (const i of today.flatMap((o) => o.items)) {
      const c = counts.get(i.name) ?? { quantity: 0, revenue: 0 };
      counts.set(i.name, { quantity: c.quantity + i.quantity, revenue: c.revenue + i.lineTotal });
    }
    const favourites = this.state.items.filter((i) => i.isAvailable).slice(0, 5);
    favourites.forEach((item, rank) => {
      const quantity = (days - 1) * (9 - rank * 2);
      if (quantity <= 0) return;
      const c = counts.get(item.name) ?? { quantity: 0, revenue: 0 };
      counts.set(item.name, { quantity: c.quantity + quantity, revenue: round(c.revenue + quantity * item.price) });
    });
    return {
      days,
      from: daily[0].date,
      to: localDay(start),
      revenue,
      orders,
      averageTicket: orders ? round(revenue / orders) : 0,
      previousRevenue: round(previous.reduce((s, p) => s + p.revenue, 0)),
      previousOrders: previous.reduce((s, p) => s + p.orders, 0),
      daily,
      topItems: [...counts.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue).slice(0, 5),
    };
  }

  /** Demo takings for a past day (the real API reads Hangfire's nightly snapshots). Stable for a given date. */
  private demoDay(date: Date, daysAgo: number) {
    const recent = [5630, 7240, 6890, 4410, 5120, 3480]; // yesterday first, as the dashboard has always shown
    const seed = date.getFullYear() * 372 + date.getMonth() * 31 + date.getDate();
    const weekend = date.getDay() === 0 || date.getDay() === 6 ? 1.35 : 1;
    const base = daysAgo >= 1 && daysAgo <= 6 ? recent[daysAgo - 1] : Math.round((3200 + ((seed * 7919) % 3600)) * weekend);
    return { date: localDay(date), orders: Math.round(base / 420), revenue: base * 3 };
  }

  // ---------------- helpers ----------------
  private isLate(o: Order) {
    const started = Date.parse(o.preparingAt ?? o.acceptedAt ?? o.placedAt);
    return o.isDelayed || (['Accepted', 'Preparing'].includes(o.status) && Date.now() - started > (o.expectedPrepMinutes + this.state.settings.delayBufferMinutes) * 60000);
  }

  private openSession(t: Table, guests: number, waiterName: string | null): TableSession {
    if (!t.isActive) throw new MockProblem(409, `${t.label} is not in service.`);
    if (t.status === 'Cleaning') throw new MockProblem(409, `${t.label} is being cleaned.`);
    if (t.currentSessionId) throw new MockProblem(409, `${t.label} already has an open session.`);
    if (guests < 1) throw new MockProblem(400, 'Guests must be at least 1.');
    const s: TableSession = { id: id(), tableId: t.id, guests, waiterName: waiterName?.trim() || null, openedAt: now(), closedAt: null };
    this.state.sessions.push(s);
    Object.assign(t, { status: 'Occupied', currentSessionId: s.id });
    return s;
  }

  private sessionOrders(sessionId: string) {
    return this.state.orders.filter((o) => o.tableSessionId === sessionId).sort((a, b) => a.placedAt.localeCompare(b.placedAt));
  }

  private tableDto(t: Table): Table {
    const session = t.currentSessionId ? this.state.sessions.find((s) => s.id === t.currentSessionId) : undefined;
    const orders = session ? this.sessionOrders(session.id) : [];
    return {
      ...t,
      openOrderCount: orders.filter((o) => OPEN.includes(o.status)).length,
      runningTotal: round(orders.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + o.total, 0)),
      seatedAt: session?.openedAt ?? null,
      guests: session?.guests ?? null,
    };
  }

  private liveOffers() {
    return this.offers().filter((o) => o.isLive);
  }

  private byQrKey(key: string) {
    const t = this.state.tables.find((x) => x.qrKey === key.trim().toLowerCase());
    if (!t) throw new MockProblem(404, "This QR code isn't valid any more. Please ask a member of staff.", 'Table.NotFound');
    return t;
  }

  rotateQrKey(tableId: string): Table {
    const t = this.find(this.state.tables, tableId, 'Table');
    t.qrKey = randomQrKey();
    return this.commit(() => this.tableDto(t), { type: 'sync' });
  }

  private find<T extends { id: string }>(list: T[], key: string, what: string): T {
    const found = list.find((x) => x.id === key);
    if (!found) throw new MockProblem(404, `${what} '${key}' was not found.`, `${what}.NotFound`);
    return found;
  }

  private commit<T>(result?: () => T, event: RealtimeEvent = { type: 'sync' }): T {
    this.save();
    const value = result?.() as T;
    const tenantId = this.tenantId;
    queueMicrotask(() => this.subject.next({ tenantId, event }));
    return value;
  }

  private save() {
    storage.set(KEY, JSON.stringify(this.store));
  }

  private load(): Store {
    const raw = storage.get(KEY);
    if (raw) {
      try {
        const store = JSON.parse(raw) as Store;
        // Demo data saved before tables had QR keys: give them the same keys a fresh demo would.
        for (const tenant of store.tenants)
          for (const t of store.data[tenant.id]?.tables ?? []) t.qrKey ??= demoQrKey(tenant.slug, t.code);
        return store;
      } catch {
        /* fall through to seed */
      }
    }
    const seeded = this.seed();
    storage.set(KEY, JSON.stringify(seeded));
    return seeded;
  }

  /** Two demo restaurants on different plans, their staff, and the platform operator. */
  private seed(): Store {
    const ember: Tenant = { id: id(), slug: 'ember-oak', name: 'Ember & Oak', plan: 'Growth', status: 'Active', createdAt: now() };
    const blue: Tenant = { id: id(), slug: 'blue-door', name: 'Blue Door Café', plan: 'Starter', status: 'Active', createdAt: now() };
    const user = (tenantId: string | null, email: string, fullName: string, role: StaffRecord['role']): StaffRecord =>
      ({ id: id(), email, fullName, role, isActive: true, password: PASSWORD, tenantId });
    return {
      tenants: [ember, blue],
      staff: [
        user(null, 'platform@restaurant.local', 'Platform admin', 'PlatformAdmin'),
        user(ember.id, 'admin@restaurant.local', 'Admin', 'Admin'),
        user(ember.id, 'waiter@restaurant.local', 'Riya (Waiter)', 'Waiter'),
        user(ember.id, 'kitchen@restaurant.local', 'Kitchen', 'Kitchen'),
        user(blue.id, 'owner@bluedoor.local', 'Kabir (Owner)', 'Admin'),
      ],
      data: {
        [ember.id]: restaurant({
          slug: ember.slug, name: 'Ember & Oak', tagline: 'Wood-fired kitchen and coffee bar', currency: 'INR', timeZoneId: 'Asia/Kolkata',
          address: '14 Lavelle Road, Bengaluru', phone: '+91 80 4000 1234', openingHours: 'Daily 7:00 am – 11:00 pm',
          palette: 'navy-pink', sample: true,
        }),
        [blue.id]: restaurant({
          slug: blue.slug, name: 'Blue Door Café', tagline: 'Neighbourhood coffee and brunch', currency: 'INR', timeZoneId: 'Asia/Kolkata',
          address: '3 Carter Road, Mumbai', phone: '+91 22 4000 5678', openingHours: 'Daily 8:00 am – 6:00 pm',
          palette: 'charcoal-blue', sample: true, tableCount: 6,
        }),
      },
    };
  }
}

interface RestaurantSeed {
  slug: string;
  name: string;
  tagline: string | null;
  currency: string;
  timeZoneId: string;
  address: string | null;
  phone: string | null;
  openingHours: string | null;
  palette: string;
  /** Start with a sample menu, tables, a booking and an offer. */
  sample: boolean;
  tableCount?: number;
}

/** What guests may see of an order at their table (mirrors OrderDto.ForGuest on the API). */
function forGuest(o: Order): Order {
  return { ...o, customerName: null, notes: null, cancelReason: null, items: o.items.map((i) => ({ ...i, notes: null })) };
}

function staffDto({ password: _, tenantId: __, ...u }: StaffRecord): StaffUser {
  return u;
}

/** A new restaurant's data, optionally with sample content (same idea as ITenantStarterContent on the API). */
function restaurant(o: RestaurantSeed): State {
  const settings: Settings = {
    name: o.name, tagline: o.tagline, currency: o.currency, taxPercent: 5, serviceChargePercent: 0, timeZoneId: o.timeZoneId,
    address: o.address, phone: o.phone, openingHours: o.openingHours, qrOrderingEnabled: true, delayBufferMinutes: 5, palette: o.palette,
  };
  if (!o.sample) return { settings, categories: [], items: [], tables: [], sessions: [], orders: [], reservations: [], offers: [], nextOrderNumber: 1001 };
  {
    const cat = (name: string, description: string | null, sortOrder: number, from: string | null = null, until: string | null = null): Category =>
      ({ id: id(), name, description, sortOrder, isActive: true, availableFrom: from, availableUntil: until, itemCount: 0 });
    const breakfast = cat('Breakfast', 'Served until 11:30', 0, '07:00:00', '11:30:00');
    const small = cat('Small plates', 'Made to share', 1);
    const mains = cat('Mains', 'From the wood-fired oven', 2);
    const desserts = cat('Desserts', null, 3);
    const drinks = cat('Drinks', 'Coffee, coolers and more', 4);

    const group = (name: string, min: number, max: number, opts: [string, number][]): ModifierGroup =>
      ({ id: id(), name, minSelect: min, maxSelect: max, options: opts.map(([n, p]) => ({ id: id(), name: n, priceDelta: p })) });
    let sort = 0;
    const item = (c: Category, name: string, description: string, price: number, prep: number, tags: MenuItem['tags'] = [], groups: ModifierGroup[] = []): MenuItem =>
      ({ id: id(), categoryId: c.id, name, description, price, prepMinutes: prep, tags, imageUrl: null, calories: null, sortOrder: sort++, isActive: true, isAvailable: true, modifierGroups: groups });
    const extras = () => group('Extras', 0, 3, [['Burrata', 180], ['Chilli oil', 30], ['Extra cheese', 80]]);

    const items = [
      item(breakfast, 'Masala omelette', 'Three eggs, green chilli, onion, sourdough toast', 280, 10, ['Spicy']),
      item(breakfast, 'Avocado sourdough', 'Smashed avocado, feta, pickled onion, seeds', 360, 8, ['Vegetarian']),
      item(small, 'Charred corn ribs', 'Smoked paprika butter, lime, cotija', 320, 12, ['Vegetarian', 'GlutenFree']),
      item(small, 'Crispy calamari', 'Lemon aioli, curry leaf salt', 420, 12, ['ChefsPick']),
      item(small, 'Burnt carrot hummus', 'Dukkah, olive oil, warm pita', 340, 6, ['Vegan', 'ContainsNuts']),
      item(mains, 'Margherita', 'San Marzano tomato, fior di latte, basil', 520, 15, ['Vegetarian'], [extras()]),
      item(mains, 'Nduja & hot honey', 'Spicy nduja, mozzarella, hot honey drizzle', 640, 15, ['Spicy', 'ChefsPick'], [extras()]),
      item(mains, 'Butter chicken risotto', 'Arborio, makhani sauce, charred chicken', 590, 20, ['New']),
      item(mains, 'Wild mushroom pappardelle', 'Fresh pasta, truffle cream, parmesan', 560, 16, ['Vegetarian']),
      item(desserts, 'Basque cheesecake', 'Burnt top, berry compote', 340, 4, ['Vegetarian']),
      item(desserts, 'Dark chocolate mousse', 'Sea salt, olive oil, hazelnut crumb', 310, 4, ['Vegetarian', 'ContainsNuts']),
      item(drinks, 'Flat white', 'Double ristretto, steamed milk', 190, 4, [], [group('Size', 1, 1, [['Regular', 0], ['Large', 60]]), group('Milk', 0, 1, [['Oat milk', 40], ['Almond milk', 40]])]),
      item(drinks, 'Cold brew tonic', '18-hour cold brew, tonic, orange', 240, 3, ['Vegan']),
      item(drinks, 'Kokum cooler', 'Kokum, mint, soda, black salt', 180, 3, ['Vegan', 'GlutenFree']),
    ];

    const table = (code: string, label: string, seats: number, area: string, x: number, y: number): Table =>
      ({ id: id(), code, qrKey: demoQrKey(o.slug, code), label, seats, area, gridX: x, gridY: y, status: 'Free', isActive: true, currentSessionId: null, openOrderCount: 0, runningTotal: 0, seatedAt: null, guests: null });
    const tables = [
      ...Array.from({ length: o.tableCount ?? 8 }, (_, i) => table(`T${i + 1}`, `Table ${i + 1}`, (i + 1) % 3 === 0 ? 6 : (i + 1) % 2 === 0 ? 4 : 2, 'Indoor', i % 4, Math.floor(i / 4))),
      ...Array.from({ length: o.tableCount ? 0 : 4 }, (_, i) => table(`P${i + 1}`, `Patio ${i + 1}`, 4, 'Terrace', i, 0)),
      ...Array.from({ length: o.tableCount ? 0 : 3 }, (_, i) => table(`B${i + 1}`, `Bar ${i + 1}`, 2, 'Bar', i, 0)),
    ];

    const evening = new Date();
    evening.setHours(20, 0, 0, 0);
    if (evening.getTime() < Date.now() + 3600_000) evening.setDate(evening.getDate() + 1);
    const later = new Date(evening.getTime() + 45 * 60000);
    const offerEnd = new Date(Date.now() + 14 * 86400000);

    return {
      settings,
      categories: [breakfast, small, mains, desserts, drinks],
      items,
      tables,
      sessions: [],
      orders: [],
      reservations: [
        { id: id(), guestName: 'Meera Iyer', phone: '+91 98450 11223', email: 'meera@example.com', partySize: 4, reservedFor: evening.toISOString(), notes: 'Birthday — window seat if possible', status: 'Requested', tableId: null, tableLabel: null, createdAt: now() },
        { id: id(), guestName: 'Arjun Rao', phone: '+91 99000 44556', email: null, partySize: 2, reservedFor: later.toISOString(), notes: null, status: 'Confirmed', tableId: tables[0].id, tableLabel: null, createdAt: now() },
      ],
      offers: [
        { id: id(), title: 'Weekday lunch', description: '10% off everything, Monday to Friday', discountPercent: 10, startsAt: new Date(Date.now() - 86400000).toISOString(), endsAt: offerEnd.toISOString(), isEnabled: true, isLive: true },
      ],
      nextOrderNumber: 1001,
    };
  }
}

const EMPTY_GUID = '00000000-0000-0000-0000-000000000000';
/** New groups/options arrive with an empty id (like Guid.Empty on the API); give them a real one. */
const realId = (value: string | null | undefined) => (value && value !== EMPTY_GUID ? value : id());

function normTime(t: string | null | undefined) {
  if (!t) return null;
  return t.length === 5 ? `${t}:00` : t;
}

export function servingNow(c: Pick<Category, 'isActive' | 'availableFrom' | 'availableUntil'>, at = new Date()) {
  if (!c.isActive) return false;
  if (!c.availableFrom || !c.availableUntil) return true;
  const mins = at.getHours() * 60 + at.getMinutes();
  const [fh, fm] = c.availableFrom.split(':').map(Number);
  const [uh, um] = c.availableUntil.split(':').map(Number);
  const from = fh * 60 + fm;
  const until = uh * 60 + um;
  return from < until ? mins >= from && mins < until : mins >= from || mins < until;
}

export function bill(orders: Order[]): Bill {
  const billable = orders.filter((o) => o.status !== 'Cancelled');
  const sum = (f: (o: Order) => number) => round(billable.reduce((s, o) => s + f(o), 0));
  return {
    subtotal: sum((o) => o.subtotal),
    discount: sum((o) => o.discountAmount),
    serviceCharge: sum((o) => o.serviceChargeAmount),
    tax: sum((o) => o.taxAmount),
    total: sum((o) => o.total),
    orderCount: billable.length,
    itemCount: billable.reduce((s, o) => s + o.items.reduce((a, i) => a + i.quantity, 0), 0),
  };
}
