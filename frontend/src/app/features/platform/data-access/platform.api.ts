import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/http/api-client';
import { CreateTenant, Tenant, UpdateSubscription } from '@shared/models';

/** Platform-operator endpoints: onboarding restaurants and managing their subscriptions. */
@Injectable({ providedIn: 'root' })
export class PlatformApi {
  private readonly api = inject(ApiClient);

  tenants = () => this.api.get<Tenant[]>('/platform/tenants');
  createTenant = (body: CreateTenant) => this.api.post<Tenant>('/platform/tenants', body);
  updateSubscription = (id: string, body: UpdateSubscription) => this.api.put<Tenant>(`/platform/tenants/${id}/subscription`, body);
}
