import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/http/api-client';
import { Settings } from '@shared/models';

@Injectable({ providedIn: 'root' })
export class SettingsApi {
  private readonly api = inject(ApiClient);
  get = () => this.api.get<Settings>('/settings');
  update = (body: Settings) => this.api.put<Settings>('/settings', body);
}
