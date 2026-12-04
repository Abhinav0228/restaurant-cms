import { Routes } from '@angular/router';
export default [{ path: '', loadComponent: () => import('./pages/reservations/reservations.page').then((m) => m.ReservationsPage), title: 'Reservations' }] satisfies Routes;
