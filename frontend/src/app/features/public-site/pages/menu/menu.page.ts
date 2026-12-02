import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { PublicSiteStore } from '@features/public-site/data-access/public-site.store';
import { DIETARY_TAGS, DietaryTag } from '@shared/models';
import { MoneyPipe } from '@shared/pipes';
import { formatTimeOfDay } from '@shared/utils/format';
import { PublicFooter, PublicHeader } from '@features/public-site/ui/public-chrome/public-chrome';

/** Read-only public menu, set like a printed menu card. Diet filters narrow it down. */
@Component({
  selector: 'app-menu-page',
  imports: [MoneyPipe, PublicHeader, PublicFooter],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './menu.page.html',
  styleUrl: './menu.page.scss',
})
export class MenuPage {
  private readonly site = inject(PublicSiteStore);
  protected readonly menu = this.site.menu;
  protected readonly diet = signal<DietaryTag | null>(null);
  protected readonly filters = DIETARY_TAGS.filter((t) => ['Vegetarian', 'Vegan', 'GlutenFree', 'Spicy'].includes(t.value));

  protected readonly filtered = computed(() => {
    const d = this.diet();
    const cats = this.menu()?.categories ?? [];
    if (!d) return cats;
    return cats
      .map((c) => ({ ...c, items: c.items.filter((i) => i.tags.includes(d) || (d === 'Vegetarian' && i.tags.includes('Vegan'))) }))
      .filter((c) => c.items.length);
  });

  constructor() {
    void this.site.load();
  }

  protected time = formatTimeOfDay;
  protected short = (t: DietaryTag) => ({ Vegetarian: 'V', Vegan: 'VG', GlutenFree: 'GF' } as Partial<Record<DietaryTag, string>>)[t]
    ?? DIETARY_TAGS.find((x) => x.value === t)?.label ?? t;
}
