import { route } from '../mock-route';

export const identityRoutes = [
  route('POST', '/auth/login', 'anonymous', (_m, r, db) => db.login(r.body.email ?? '', r.body.password ?? '')),
  route('GET', '/staff', 'staff', (_m, _r, db) => db.staff(), ['Admin']),
  route('POST', '/staff', 'staff', (_m, r, db) => db.createStaff(r.body), ['Admin']),
];
