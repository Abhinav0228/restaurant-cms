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
