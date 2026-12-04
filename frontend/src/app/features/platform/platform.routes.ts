import { Routes } from '@angular/router';
export default [{ path: '', loadComponent: () => import('./pages/tenants/tenants.page').then((m) => m.TenantsPage), title: 'Restaurants' }] satisfies Routes;
