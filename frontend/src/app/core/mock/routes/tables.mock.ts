import { FLOOR, MANAGERS, route } from '../mock-route';

export const tableRoutes = [
  route('GET', '/tables', 'staff', (_m, _r, db) => db.tables(), FLOOR),
  route('GET', '/tables/{id}', 'staff', (m, _r, db) => db.tableDetail(m[1]), FLOOR),
  route('POST', '/tables/{id}/seat', 'staff', (m, r, db) => db.openTable(m[1], r.body.guests, r.body.waiterName), FLOOR),
  route('POST', '/tables/{id}/settle', 'staff', (m, _r, db) => db.closeTable(m[1]), FLOOR),
  route('POST', '/tables/{id}/clean', 'staff', (m, _r, db) => db.markClean(m[1]), FLOOR),
  route('POST', '/tables', 'staff', (_m, r, db) => db.saveTable(r.body), MANAGERS),
  route('PUT', '/tables/{id}', 'staff', (m, r, db) => db.saveTable(r.body, m[1]), MANAGERS),
  route('POST', '/tables/{id}/qr-key', 'staff', (m, _r, db) => db.rotateQrKey(m[1]), MANAGERS),
  route('DELETE', '/tables/{id}', 'staff', (m, _r, db) => db.deleteTable(m[1]), MANAGERS),
];
