import { Routes } from '@angular/router';
export default [{ path: '', loadComponent: () => import('./pages/dashboard/dashboard.page').then((m) => m.DashboardPage), title: 'Today' }] satisfies Routes;
