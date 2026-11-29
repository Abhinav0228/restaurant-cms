import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/http/api-client';
import { Dashboard } from '@shared/models';

@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private readonly api = inject(ApiClient);
  today = () => this.api.get<Dashboard>('/dashboard');
}
