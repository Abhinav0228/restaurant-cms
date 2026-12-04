import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { authGuard, restaurantStaffGuard, roleGuard } from '@core/auth';
import { APP_CONFIG } from '@core/config/app-config';
import { tenantRouteGuard } from '@core/tenant/tenant.store';

/** Sends addresses without a restaurant (old links, printed QR codes) to the default restaurant's guest site. */
const toDefaultTenant = (path: string) => () => inject(Router).parseUrl(`/r/${inject(APP_CONFIG).defaultTenant}${path}`);

const FLOOR_STAFF = roleGuard('Admin', 'Manager', 'Waiter');
const MANAGERS = roleGuard('Admin', 'Manager');

export const routes: Routes = [
  // Guest site of one restaurant: /r/ember-oak, /r/ember-oak/menu, /r/ember-oak/t/T4
  {
    path: 'r/:tenant',
    canActivate: [tenantRouteGuard],
    children: [
      { path: 't', loadChildren: () => import('@features/qr-ordering/qr-ordering.routes') },
      { path: '', loadChildren: () => import('@features/public-site/public-site.routes') },
    ],
  },

  { path: 'login', loadComponent: () => import('@features/auth/login/login.page').then((m) => m.LoginPage), title: 'Sign in' },

  // Restaurant staff portal
  {
    path: 'admin',
    canActivate: [authGuard, restaurantStaffGuard],
    loadComponent: () => import('@layout/admin-shell/admin-shell').then((m) => m.AdminShell),
    children: [
      { path: '', canActivate: [FLOOR_STAFF], loadChildren: () => import('@features/dashboard/dashboard.routes') },
      { path: 'floor', canActivate: [FLOOR_STAFF], loadChildren: () => import('@features/floor/floor.routes') },
      { path: 'orders', loadChildren: () => import('@features/orders/orders.routes').then((m) => m.ORDERS_ROUTES) },
      { path: 'kitchen', loadChildren: () => import('@features/orders/orders.routes').then((m) => m.KITCHEN_ROUTES) },
      { path: 'menu', canActivate: [MANAGERS], loadChildren: () => import('@features/menu/menu.routes') },
      { path: 'reservations', canActivate: [FLOOR_STAFF], loadChildren: () => import('@features/reservations/reservations.routes') },
      { path: 'offers', canActivate: [MANAGERS], loadChildren: () => import('@features/offers/offers.routes') },
      { path: 'settings', canActivate: [MANAGERS], loadChildren: () => import('@features/settings/settings.routes') },
    ],
  },

  // Platform console (the company selling the product)
  {
    path: 'platform',
    canActivate: [authGuard, roleGuard('PlatformAdmin')],
    loadChildren: () => import('@features/platform/platform.routes'),
  },

  { path: 't/:code', redirectTo: ({ params }) => `/r/${inject(APP_CONFIG).defaultTenant}/t/${params['code']}` },
  { path: 'menu', canActivate: [toDefaultTenant('/menu')], children: [] },
  { path: 'reserve', canActivate: [toDefaultTenant('/reserve')], children: [] },
  { path: '', pathMatch: 'full', canActivate: [toDefaultTenant('')], children: [] },
  { path: '**', redirectTo: '' },
];
