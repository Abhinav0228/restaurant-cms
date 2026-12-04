import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TenantStore } from '@core/tenant/tenant.store';
import { PublicSiteStore } from '@features/public-site/data-access/public-site.store';
import { MenuItem } from '@shared/models';
import { MoneyPipe } from '@shared/pipes';
import { PublicFooter, PublicHeader } from '@features/public-site/ui/public-chrome/public-chrome';

/** Guest landing page. The name is the hero; a short, real menu board does the selling. */
@Component({
  selector: 'app-home',
  imports: [RouterLink, MoneyPipe, PublicHeader, PublicFooter],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage {
  protected readonly tenant = inject(TenantStore);
  private readonly site = inject(PublicSiteStore);
  protected readonly menu = this.site.menu;
  protected readonly notFound = this.site.notFound;
  protected readonly info = computed(() => this.menu());
  protected readonly name = computed(() => this.menu()?.restaurantName ?? '');

  /** Chef's picks first, then one dish per section, up to six. */
  protected readonly picks = computed<MenuItem[]>(() => {
    const cats = this.menu()?.categories ?? [];
    const all = cats.flatMap((c) => c.items.filter((i) => i.isAvailable));
    const chef = all.filter((i) => i.tags.includes('ChefsPick'));
    const rest = cats.map((c) => c.items.find((i) => i.isAvailable && !chef.includes(i))).filter((i): i is MenuItem => !!i);
    return [...chef, ...rest].slice(0, 6);
  });

  constructor() {
    void this.site.load();
  }

  protected lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
}
