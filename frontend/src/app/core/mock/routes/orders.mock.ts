import { route } from '../mock-route';

const param = (r: { params: { get(k: string): string | null } }, k: string) => r.params.get(k) ?? undefined;

export const orderRoutes = [
  route('GET', '/orders', 'staff', (_m, r, db) => db.orders({
    status: param(r, 'status'), tableId: param(r, 'tableId'), activeOnly: param(r, 'activeOnly'),
    from: param(r, 'from'), to: param(r, 'to'), page: param(r, 'page'), pageSize: param(r, 'pageSize'),
  })),
  route('POST', '/orders', 'staff', (_m, r, db) => db.placeStaffOrder(r.body), ['Admin', 'Manager', 'Waiter']),
  route('PATCH', '/orders/{id}/status', 'staff', (m, r, db) => db.changeOrderStatus(m[1], r.body.status, r.body.reason)),
];
