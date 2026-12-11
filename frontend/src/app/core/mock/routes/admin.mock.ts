import { MANAGERS, route } from '../mock-route';

/** Offers, settings and the dashboard. */
export const adminRoutes = [
  route('GET', '/offers', 'staff', (_m, _r, db) => db.offers(), MANAGERS),
  route('POST', '/offers', 'staff', (_m, r, db) => db.saveOffer(r.body), MANAGERS),
  route('PUT', '/offers/{id}', 'staff', (m, r, db) => db.saveOffer(r.body, m[1]), MANAGERS),
  route('DELETE', '/offers/{id}', 'staff', (m, _r, db) => db.deleteOffer(m[1]), MANAGERS),
  route('GET', '/settings', 'staff', (_m, _r, db) => db.settings()),
  route('PUT', '/settings', 'staff', (_m, r, db) => db.updateSettings(r.body), MANAGERS),
  route('GET', '/dashboard', 'staff', (_m, _r, db) => db.dashboard()),
  route('GET', '/dashboard/sales', 'staff', (_m, r, db) => db.salesRange(Number(r.params.get('days') ?? 7))),
];
