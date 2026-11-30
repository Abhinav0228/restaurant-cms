import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/http/api-client';
import { Order, OrderStatus, PagedResult, PlaceOrder } from '@shared/models';

export interface OrderQuery {
  status?: OrderStatus;
  tableId?: string;
  activeOnly?: boolean;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

@Injectable({ providedIn: 'root' })
export class OrdersApi {
  private readonly api = inject(ApiClient);

  /** One page of orders, newest first. */
  list = (query: OrderQuery = {}) => this.api.get<PagedResult<Order>>('/orders', { ...query });
  /** Every open order (kitchen and floor screens): open orders are few, so one large page covers them. */
  active = async () => (await this.list({ activeOnly: true, pageSize: 200 })).items;
  get = (id: string) => this.api.get<Order>(`/orders/${id}`);
  place = (body: PlaceOrder) => this.api.post<Order>('/orders', body);
  changeStatus = (id: string, status: OrderStatus, reason?: string | null) =>
    this.api.patch<Order>(`/orders/${id}/status`, { status, reason: reason ?? null });
}
