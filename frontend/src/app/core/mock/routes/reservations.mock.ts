import { FLOOR, route } from '../mock-route';

export const reservationRoutes = [
  route('GET', '/reservations', 'staff', (_m, r, db) => db.reservations(r.params.get('from'), r.params.get('to'), r.params.get('status')), FLOOR),
  route('POST', '/reservations', 'staff', (_m, r, db) => db.createReservation(r.body), FLOOR),
  route('PATCH', '/reservations/{id}/status', 'staff', (m, r, db) => db.changeReservationStatus(m[1], r.body.status, r.body.tableId), FLOOR),
];
