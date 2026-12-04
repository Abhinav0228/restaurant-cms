import { Injectable, computed, inject, signal } from '@angular/core';
import { ApiError } from '@core/http/api-error';
import { TenantStore } from '@core/tenant/tenant.store';
import { applyPalette } from '@core/theme/palette';
import { PublicMenu } from '@shared/models';
import { PublicSiteApi } from './public-site.api';

/** The guest site's restaurant: its menu, details and brand palette, loaded once per restaurant. */
@Injectable({ providedIn: 'root' })
export class PublicSiteStore {
  private readonly api = inject(PublicSiteApi);
  private readonly tenant = inject(TenantStore);
  private loadedFor: string | null = null;

  readonly menu = signal<PublicMenu | null>(null);
  readonly notFound = signal(false);
  readonly name = computed(() => this.menu()?.restaurantName ?? '');

  async load() {
    const slug = this.tenant.publicSlug();
    if (this.loadedFor === slug) return;
    this.loadedFor = slug;
    this.menu.set(null);
    this.notFound.set(false);
    try {
      const menu = await this.api.menu();
      if (this.tenant.publicSlug() !== slug) return; // the guest moved to another restaurant meanwhile
      this.menu.set(menu);
      applyPalette(menu.palette);
    } catch (e) {
      this.loadedFor = null;
      if (ApiError.from(e).status === 404) this.notFound.set(true);
    }
  }
}
