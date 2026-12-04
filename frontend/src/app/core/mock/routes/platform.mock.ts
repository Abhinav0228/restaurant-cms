import { route } from '../mock-route';

export const platformRoutes = [
  route('GET', '/platform/tenants', 'platform', (_m, _r, db) => db.tenants()),
  route('POST', '/platform/tenants', 'platform', (_m, r, db) => db.createTenant(r.body)),
  route('PUT', '/platform/tenants/{id}/subscription', 'platform', (m, r, db) => db.updateSubscription(m[1], r.body)),
];
