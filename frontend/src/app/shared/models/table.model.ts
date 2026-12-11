import { Order } from './order.model';

export type TableStatus = 'Free' | 'Occupied' | 'Reserved' | 'Cleaning';

export interface Table {
  id: string;
  code: string;
  /** Secret part of the table's QR URL (staff only). Rotate it to retire printed codes. */
  qrKey: string;
  label: string;
  seats: number;
  area: string;
  status: TableStatus;
  gridX: number;
  gridY: number;
  isActive: boolean;
  currentSessionId: string | null;
  openOrderCount: number;
  runningTotal: number;
  seatedAt: string | null;
  guests: number | null;
}

export interface SaveTable {
  code: string;
  label: string;
  seats: number;
  area: string;
  gridX: number;
  gridY: number;
  isActive: boolean;
}

export interface TableSession {
  id: string;
  tableId: string;
  guests: number;
  waiterName: string | null;
  openedAt: string;
  closedAt: string | null;
}

export interface Bill {
  subtotal: number;
  discount: number;
  serviceCharge: number;
  tax: number;
  total: number;
  orderCount: number;
  itemCount: number;
}

export interface TableDetail {
  table: Table;
  session: TableSession | null;
  orders: Order[];
  bill: Bill | null;
}

export interface PublicTable {
  code: string;
  label: string;
  restaurantName: string;
  currency: string;
  qrOrderingEnabled: boolean;
  canOrder: boolean;
  message: string | null;
}
