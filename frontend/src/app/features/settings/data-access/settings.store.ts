import { Injectable, inject, signal } from '@angular/core';
import { applyPalette } from '@core/theme/palette';
import { Settings } from '@shared/models';
import { SettingsApi } from './settings.api';

/** The restaurant's settings, shared across the staff portal (currency, name, palette). Loaded once, refreshed on save. */
@Injectable({ providedIn: 'root' })
export class SettingsStore {
  private readonly api = inject(SettingsApi);
  readonly value = signal<Settings | null>(null);
  readonly currency = signal('INR');

  async load() {
    try {
      this.set(await this.api.get());
    } catch {
      /* keep defaults */
    }
  }

  async save(body: Settings) {
    const saved = await this.api.update(body);
    this.set(saved);
    return saved;
  }

  set(s: Settings) {
    this.value.set(s);
    this.currency.set(s.currency);
    applyPalette(s.palette);
  }

  clear() {
    this.value.set(null);
  }
}
