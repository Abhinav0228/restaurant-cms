import { route } from '../mock-route';

/** Guest site and QR ordering. Paths are relative to /public/{tenant}. */
export const publicRoutes = [
  route('GET', '/menu', 'public', (_m, _r, db) => db.publicMenu()),
  route('GET', '/tables/{code}', 'public', (m, _r, db) => db.publicTable(decodeURIComponent(m[1]))),
  route('GET', '/tables/{code}/orders', 'public', (m, _r, db) => db.publicTableOrders(decodeURIComponent(m[1]))),
  route('POST', '/tables/{code}/orders', 'public', (m, r, db) => db.placeQrOrder(decodeURIComponent(m[1]), r.body)),
  route('POST', '/reservations', 'public', (_m, r, db) => db.createReservation(r.body)),
];
