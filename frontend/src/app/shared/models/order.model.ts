export type OrderType = 'DineIn' | 'Takeaway' | 'QrDineIn';

export type OrderStatus = 'Pending' | 'Accepted' | 'Preparing' | 'Ready' | 'Served' | 'Completed' | 'Cancelled';

export interface OrderModifier {
  name: string;
  priceDelta: number;
}

export interface OrderItem {
  id: string;
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  notes: string | null;
  modifiers: OrderModifier[];
  lineTotal: number;
}

export interface Order {
  id: string;
  number: number;
  type: OrderType;
  status: OrderStatus;
  tableId: string | null;
  tableLabel: string | null;
  tableSessionId: string | null;
  customerName: string | null;
  notes: string | null;
  items: OrderItem[];
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  serviceChargeAmount: number;
  taxAmount: number;
  total: number;
  expectedPrepMinutes: number;
  isDelayed: boolean;
  placedAt: string;
  acceptedAt: string | null;
  preparingAt: string | null;
  readyAt: string | null;
  servedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
}

export interface OrderLine {
  menuItemId: string;
  quantity: number;
  modifierOptionIds: string[];
  notes: string | null;
}

export interface PlaceOrder {
  type: OrderType;
  tableId: string | null;
  customerName: string | null;
  notes: string | null;
  lines: OrderLine[];
  guests?: number | null;
}

export interface PlaceQrOrder {
  customerName: string | null;
  notes: string | null;
  lines: OrderLine[];
}
