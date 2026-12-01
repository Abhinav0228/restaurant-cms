import { Injectable, inject } from '@angular/core';
import { ApiClient, seg } from '@core/http/api-client';
import { TenantStore } from '@core/tenant/tenant.store';
import { CreateReservation, PublicMenu, Reservation } from '@shared/models';

/** Guest-facing endpoints of the restaurant in the URL (/api/v1/public/{tenant}/...). */
@Injectable({ providedIn: 'root' })
export class PublicSiteApi {
  private readonly api = inject(ApiClient);
  private readonly tenant = inject(TenantStore);

  private path = (p: string) => `/public/${seg(this.tenant.publicSlug())}${p}`;

  menu = () => this.api.get<PublicMenu>(this.path('/menu'));
  requestReservation = (body: CreateReservation) => this.api.post<Reservation>(this.path('/reservations'), body);
}
