import { Order, OrderType } from '@shared/models';

/**
 * Quotes a value for CSV (RFC 4180): wraps it in double quotes when it holds a comma,
 * quote or line break, and doubles any quotes inside. Text that a spreadsheet would run
 * as a formula (starting with = + - @, tab or carriage return) gets a leading apostrophe.
 */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  let s = value;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Rows to CSV text with CRLF line endings, as Excel expects. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

const TYPE_LABEL: Record<OrderType, string> = { DineIn: 'Dine in', QrDineIn: 'QR at table', Takeaway: 'Takeaway' };

export const ORDER_CSV_HEADER = [
  'Order', 'Placed at', 'Type', 'Table', 'Customer', 'Status', 'Items',
  'Subtotal', 'Discount', 'Service charge', 'Tax', 'Total', 'Cancel reason',
];

/** Money as a plain number with two decimals, so spreadsheets can sum the column. */
const amount = (n: number) => Math.round(n * 100) / 100;

/** "2× Margherita (Burrata), 1× Lime soda" */
export function itemsSummary(o: Order) {
  return o.items
    .map((i) => `${i.quantity}× ${i.name}${i.modifiers.length ? ` (${i.modifiers.map((m) => m.name).join(', ')})` : ''}`)
    .join(', ');
}

/** One row per order, oldest first, with a totals row for orders that weren't cancelled. */
export function ordersToCsv(orders: Order[], formatTime: (iso: string) => string = (iso) => iso): string {
  const sorted = [...orders].sort((a, b) => a.placedAt.localeCompare(b.placedAt));
  const rows: (string | number | null)[][] = [ORDER_CSV_HEADER];
  for (const o of sorted) {
    rows.push([
      o.number, formatTime(o.placedAt), TYPE_LABEL[o.type], o.tableLabel, o.customerName, o.status, itemsSummary(o),
      amount(o.subtotal), amount(o.discountAmount), amount(o.serviceChargeAmount), amount(o.taxAmount), amount(o.total),
      o.cancelReason,
    ]);
  }
  const billed = sorted.filter((o) => o.status !== 'Cancelled');
  const sum = (pick: (o: Order) => number) => amount(billed.reduce((s, o) => s + pick(o), 0));
  rows.push([
    'Total', null, null, null, null, `${billed.length} of ${sorted.length} orders`, null,
    sum((o) => o.subtotal), sum((o) => o.discountAmount), sum((o) => o.serviceChargeAmount), sum((o) => o.taxAmount), sum((o) => o.total),
    null,
  ]);
  return toCsv(rows);
}

/** "orders-2026-12-11.csv" for the local date. */
export function ordersFileName(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `orders-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.csv`;
}

/** Saves CSV text as a file. The byte order mark lets Excel read ₹ and accented names correctly. */
export function downloadCsv(fileName: string, csv: string) {
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
