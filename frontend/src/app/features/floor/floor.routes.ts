import { Routes } from '@angular/router';
export default [{ path: '', loadComponent: () => import('./pages/floor/floor.page').then((m) => m.FloorPage), title: 'Floor' }] satisfies Routes;
