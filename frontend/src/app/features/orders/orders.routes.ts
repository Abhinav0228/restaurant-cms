import { Routes } from '@angular/router';

export const ORDERS_ROUTES = [{ path: '', loadComponent: () => import('./pages/orders/orders.page').then((m) => m.OrdersPage), title: 'Orders' }] satisfies Routes;
export const KITCHEN_ROUTES = [{ path: '', loadComponent: () => import('./pages/kitchen/kitchen.page').then((m) => m.KitchenPage), title: 'Kitchen' }] satisfies Routes;
