import { Routes } from '@angular/router';

/** The restaurant's own website, under /r/:tenant. */
export default [
  { path: '', loadComponent: () => import('./pages/home/home.page').then((m) => m.HomePage), title: 'Welcome' },
  { path: 'menu', loadComponent: () => import('./pages/menu/menu.page').then((m) => m.MenuPage), title: 'Menu' },
  { path: 'reserve', loadComponent: () => import('./pages/reserve/reserve.page').then((m) => m.ReservePage), title: 'Book a table' },
] satisfies Routes;
