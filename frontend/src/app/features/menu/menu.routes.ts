import { Routes } from '@angular/router';
export default [{ path: '', loadComponent: () => import('./pages/menu-admin/menu-admin.page').then((m) => m.MenuAdminPage), title: 'Menu' }] satisfies Routes;
