import { Injectable, inject } from '@angular/core';
import { ApiClient, seg } from '@core/http/api-client';
import { TenantStore } from '@core/tenant/tenant.store';
import { Order, PlaceQrOrder, PublicMenu, PublicTable } from '@shared/models';

/** What a guest's phone talks to after scanning a table's QR code. */
@Injectable({ providedIn: 'root' })
export class QrOrderingApi {
  private readonly api = inject(ApiClient);
  private readonly tenant = inject(TenantStore);

  private path = (p: string) => `/public/${seg(this.tenant.publicSlug())}${p}`;

  menu = () => this.api.get<PublicMenu>(this.path('/menu'));
  table = (code: string) => this.api.get<PublicTable>(this.path(`/tables/${seg(code)}`));
  tableOrders = (code: string) => this.api.get<Order[]>(this.path(`/tables/${seg(code)}/orders`));
  place = (code: string, body: PlaceQrOrder) => this.api.post<Order>(this.path(`/tables/${seg(code)}/orders`), body);
}
