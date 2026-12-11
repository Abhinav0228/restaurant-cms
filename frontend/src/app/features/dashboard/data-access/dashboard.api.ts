import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/http/api-client';
import { Dashboard, SalesRange } from '@shared/models';

@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private readonly api = inject(ApiClient);
  today = () => this.api.get<Dashboard>('/dashboard');
  /** Sales for the last `days` days, today included, with the period before for comparison. */
  sales = (days: number) => this.api.get<SalesRange>('/dashboard/sales', { days });
}
