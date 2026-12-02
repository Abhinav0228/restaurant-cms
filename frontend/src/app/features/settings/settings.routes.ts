import { Routes } from '@angular/router';
export default [{ path: '', loadComponent: () => import('./pages/settings/settings.page').then((m) => m.SettingsPage), title: 'Settings' }] satisfies Routes;
