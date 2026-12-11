export interface TopSeller {
  name: string;
  quantity: number;
  revenue: number;
}

export interface Dashboard {
  revenueToday: number;
  ordersToday: number;
  averageTicket: number;
  activeOrders: number;
  delayedOrders: number;
  tablesOccupied: number;
  tablesTotal: number;
  reservationsToday: number;
  topItems: TopSeller[];
  ordersByHour: { hour: number; orders: number; revenue: number }[];
  last7Days: { date: string; orders: number; revenue: number }[];
}

/** Sales over the last `days` days (today included), next to the same number of days before them. */
export interface SalesRange {
  days: number;
  from: string; // "yyyy-MM-dd"
  to: string;
  revenue: number;
  orders: number;
  averageTicket: number;
  previousRevenue: number;
  previousOrders: number;
  daily: { date: string; orders: number; revenue: number }[];
  topItems: TopSeller[];
}
