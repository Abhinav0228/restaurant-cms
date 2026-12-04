import { Routes } from '@angular/router';

/** Opened by scanning a table's QR code: /r/:tenant/t/:code */
export default [
  { path: ':code', loadComponent: () => import('./pages/qr-order/qr-order.page').then((m) => m.QrOrderPage), title: 'Order at your table' },
] satisfies Routes;
