import { Routes } from '@angular/router';
export default [{ path: '', loadComponent: () => import('./pages/offers/offers.page').then((m) => m.OffersPage), title: 'Offers' }] satisfies Routes;
