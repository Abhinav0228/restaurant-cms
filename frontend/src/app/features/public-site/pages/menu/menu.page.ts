import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { PublicSiteStore } from '@features/public-site/data-access/public-site.store';
import { DIETARY_TAGS, DietaryTag } from '@shared/models';
import { MoneyPipe } from '@shared/pipes';
import { formatTimeOfDay } from '@shared/utils/format';
import {
  DIET_FILTERS,
  DietFilter,
  EMPTY_QUERY,
  MenuQuery,
  countLabel,
  filterCategories,
  isEmptyQuery,
  queryFromParams,
  queryToParams,
  toggleDiet,
} from '@shared/utils/menu-filter';
import { PublicFooter, PublicHeader } from '@features/public-site/ui/public-chrome/public-chrome';

/**
 * Read-only public menu, set like a printed menu card. Guests can search it and narrow it by diet.
 * The search lives in the URL (?q=…&diet=…), so a filtered menu can be shared or bookmarked.
 */
@Component({
  selector: 'app-menu-page',
  imports: [MoneyPipe, PublicHeader, PublicFooter],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './menu.page.html',
  styleUrl: './menu.page.scss',
})
export class MenuPage {
  private readonly site = inject(PublicSiteStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly menu = this.site.menu;
  protected readonly filters = DIET_FILTERS;
  protected readonly query = signal<MenuQuery>(queryFromParams(this.route.snapshot.queryParamMap));
  protected readonly searching = computed(() => !isEmptyQuery(this.query()));
  protected readonly filtered = computed(() => filterCategories(this.menu()?.categories ?? [], this.query()));
  protected readonly resultLabel = computed(() => countLabel(this.filtered()));

  constructor() {
    void this.site.load();
    // Mirror the search into the URL without adding a history entry per keystroke.
    effect(() => {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: queryToParams(this.query()),
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  protected setText(text: string) {
    this.query.update((q) => ({ ...q, text }));
  }

  protected toggle(diet: DietFilter) {
    this.query.update((q) => toggleDiet(q, diet));
  }

  protected isOn(diet: DietFilter) {
    return this.query().diets.includes(diet);
  }

  protected clear() {
    this.query.set(EMPTY_QUERY);
  }

  protected time = formatTimeOfDay;
  protected short = (t: DietaryTag) => ({ Vegetarian: 'V', Vegan: 'VG', GlutenFree: 'GF' } as Partial<Record<DietaryTag, string>>)[t]
    ?? DIETARY_TAGS.find((x) => x.value === t)?.label ?? t;
}
