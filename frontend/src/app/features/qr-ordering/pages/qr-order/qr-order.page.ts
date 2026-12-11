import { ChangeDetectionStrategy, Component, OnDestroy, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { QrOrderingApi } from '@features/qr-ordering/data-access/qr-ordering.api';
import { errorMessage } from '@core/http/api-error';
import { applyPalette } from '@core/theme/palette';
import { DIETARY_TAGS, MenuItem, Order, PublicMenu, PublicTable } from '@shared/models';
import { MoneyPipe } from '@shared/pipes';
import { Toasts } from '@core/ui/toasts';
import { formatTimeOfDay } from '@shared/utils/format';
import { DIET_FILTERS, DietFilter, EMPTY_QUERY, MenuQuery, countLabel, filterCategories, isEmptyQuery, toggleDiet } from '@shared/utils/menu-filter';
import { Cart, optionNames, unitPrice } from '@shared/cart/cart';
import { Icon } from '@shared/ui/icon/icon';
import { ItemChoice, ItemOptions } from '@shared/ui/item-options/item-options';
import { STATUS_LABEL } from '@shared/ui/order-ticket/order-ticket';

/**
 * What a guest sees after scanning the QR code on their table: the live menu, a cart,
 * and the status of everything they've ordered during this visit. Orders are linked to the table.
 */
@Component({
  selector: 'app-qr-order',
  imports: [FormsModule, MoneyPipe, Icon, ItemOptions],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './qr-order.page.html',
  styleUrl: './qr-order.page.scss',
})
export class QrOrderPage implements OnDestroy {
  private readonly qrApi = inject(QrOrderingApi);
  private readonly toasts = inject(Toasts);

  /** Bound from the route: /t/:code. The value is the table's secret QR key. */
  readonly code = input.required<string>();

  protected readonly table = signal<PublicTable | null>(null);
  protected readonly menu = signal<PublicMenu | null>(null);
  protected readonly myOrders = signal<Order[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly reviewing = signal(false);
  protected readonly choosing = signal<MenuItem | null>(null);
  protected readonly confirmation = signal<Order | null>(null);
  protected readonly busy = signal(false);
  protected readonly activeCat = signal<string | null>(null);
  protected readonly cart = new Cart();
  protected readonly dietFilters = DIET_FILTERS;
  protected readonly query = signal<MenuQuery>(EMPTY_QUERY);
  protected readonly searching = computed(() => !isEmptyQuery(this.query()));
  /** The menu narrowed by the guest's search; categories with no matches are hidden. */
  protected readonly categories = computed(() => filterCategories(this.menu()?.categories ?? [], this.query()));
  protected readonly resultLabel = computed(() => countLabel(this.categories()));
  protected name = '';
  protected notes = '';
  private poll: ReturnType<typeof setInterval> | undefined;

  constructor() {
    effect(() => void this.load(this.code()));
    // Guests don't have a staff login, so the status list refreshes by polling.
    this.poll = setInterval(() => void this.refreshOrders(), 10000);
  }

  ngOnDestroy() {
    clearInterval(this.poll);
  }

  private async load(code: string) {
    try {
      const [table, menu] = await Promise.all([this.qrApi.table(code), this.qrApi.menu()]);
      this.table.set(table);
      this.menu.set(menu);
      applyPalette(menu.palette);
      this.activeCat.set(menu.categories.find((c) => c.servingNow)?.id ?? menu.categories[0]?.id ?? null);
      await this.refreshOrders();
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  private async refreshOrders() {
    if (!this.table()) return;
    try {
      this.myOrders.set((await this.qrApi.tableOrders(this.code())).filter((o) => o.status !== 'Completed'));
    } catch {
      /* keep last known */
    }
  }

  protected pick(item: MenuItem) {
    if (item.modifierGroups.length) this.choosing.set(item);
    else this.cart.add(item);
  }

  protected added(c: ItemChoice) {
    this.cart.add(c.item, c.optionIds, c.quantity, c.notes);
    this.choosing.set(null);
  }

  protected async placeOrder() {
    this.busy.set(true);
    try {
      const order = await this.qrApi.place(this.code(), {
        customerName: this.name.trim() || null,
        notes: this.notes.trim() || null,
        lines: this.cart.toOrderLines(),
      });
      this.cart.clear();
      this.notes = '';
      this.reviewing.set(false);
      this.confirmation.set(order);
      await this.refreshOrders();
    } catch (e) {
      this.toasts.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected jump(ev: Event, id: string) {
    ev.preventDefault();
    this.activeCat.set(id);
    document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  protected setText(text: string) {
    this.query.update((q) => ({ ...q, text }));
  }

  protected toggleDiet(diet: DietFilter) {
    this.query.update((q) => toggleDiet(q, diet));
  }

  protected isOn(diet: DietFilter) {
    return this.query().diets.includes(diet);
  }

  protected clearSearch() {
    this.query.set(EMPTY_QUERY);
  }

  protected guestStatus(o: Order) {
    if (o.status === 'Pending') return 'Received';
    if (o.status === 'Served') return 'Served';
    return STATUS_LABEL[o.status];
  }

  protected summary(o: Order) {
    return o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ');
  }

  protected tagLabel = (t: string) => DIETARY_TAGS.find((d) => d.value === t)?.label ?? t;
  protected time = formatTimeOfDay;
  protected price = unitPrice;
  protected names = (item: MenuItem, ids: string[]) => optionNames(item, ids).join(', ');
}
