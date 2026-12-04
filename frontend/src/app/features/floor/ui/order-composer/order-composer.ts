import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MenuApi } from '@features/menu/data-access/menu.api';
import { OrdersApi } from '@features/orders/data-access/orders.api';
import { errorMessage } from '@core/http/api-error';
import { Category, MenuItem, Order } from '@shared/models';
import { MoneyPipe } from '@shared/pipes';
import { Toasts } from '@core/ui/toasts';
import { Cart, optionNames, unitPrice } from '@shared/cart/cart';
import { Icon } from '@shared/ui/icon/icon';
import { ItemChoice, ItemOptions } from '@shared/ui/item-options/item-options';

/** Staff order entry: pick items quickly, then send to the kitchen. Dine-in when a table is given, otherwise takeaway. */
@Component({
  selector: 'app-order-composer',
  imports: [FormsModule, MoneyPipe, Icon, ItemOptions],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './order-composer.html',
  styleUrl: './order-composer.scss',
})
export class OrderComposer {
  private readonly destroyRef = inject(DestroyRef);
  private readonly menuApi = inject(MenuApi);
  private readonly ordersApi = inject(OrdersApi);
  private readonly toasts = inject(Toasts);

  readonly tableId = input<string | null>(null);
  readonly currency = input('INR');
  readonly placed = output<Order>();
  readonly cancelled = output<void>();

  protected readonly categories = signal<Category[]>([]);
  private readonly items = signal<MenuItem[]>([]);
  protected readonly cat = signal<string | null>(null);
  protected readonly choosing = signal<MenuItem | null>(null);
  protected readonly busy = signal(false);
  protected readonly cart = new Cart();
  private readonly q = signal('');
  protected customer = '';
  protected notes = '';

  protected get query() {
    return this.q();
  }
  protected set query(v: string) {
    this.q.set(v);
  }

  protected readonly visible = computed(() => {
    const q = this.q().trim().toLowerCase();
    const activeCats = new Set(this.categories().filter((c) => c.isActive).map((c) => c.id));
    return this.items().filter((i) => i.isActive && activeCats.has(i.categoryId) && (!this.cat() || i.categoryId === this.cat()) && (!q || i.name.toLowerCase().includes(q)));
  });

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      const [cats, items] = await Promise.all([this.menuApi.categories(), this.menuApi.items()]);
      this.categories.set(cats.filter((c) => c.isActive));
      this.items.set(items);
    } catch (e) {
      this.toasts.error(errorMessage(e));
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

  protected price = unitPrice;
  protected names = (item: MenuItem, ids: string[]) => optionNames(item, ids).join(', ');

  protected async place() {
    this.busy.set(true);
    try {
      const tableId = this.tableId();
      const order = await this.ordersApi.place({
        type: tableId ? 'DineIn' : 'Takeaway',
        tableId,
        customerName: this.customer.trim() || null,
        notes: this.notes.trim() || null,
        lines: this.cart.toOrderLines(),
        guests: null,
      });
      this.cart.clear();
      if (!this.destroyRef.destroyed) this.placed.emit(order); // the sheet may have been closed meanwhile
    } catch (e) {
      this.toasts.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
