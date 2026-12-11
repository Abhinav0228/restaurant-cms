import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { OrdersApi } from '@features/orders/data-access/orders.api';
import { errorMessage } from '@core/http/api-error';
import { AuthStore } from '@core/auth';
import { Order, OrderStatus } from '@shared/models';
import { Realtime } from '@core/realtime/realtime.service';
import { SettingsStore } from '@features/settings/data-access/settings.store';
import { Toasts } from '@core/ui/toasts';
import { nowSignal } from '@shared/utils/format';
import { downloadCsv, ordersFileName, ordersToCsv } from '@shared/utils/csv';
import { byUrgency } from '@shared/utils/ticket-timer';
import { Icon } from '@shared/ui/icon/icon';
import { OrderTicket } from '@shared/ui/order-ticket/order-ticket';
import { OrderComposer } from '@features/floor/ui/order-composer/order-composer';

const COLUMNS: { key: string; title: string; statuses: OrderStatus[] }[] = [
  { key: 'new', title: 'New', statuses: ['Pending', 'Accepted'] },
  { key: 'cooking', title: 'Cooking', statuses: ['Preparing'] },
  { key: 'ready', title: 'Ready to serve', statuses: ['Ready'] },
  { key: 'done', title: 'Served today', statuses: ['Served', 'Completed', 'Cancelled'] },
];

/** All orders by stage. Columns are the kitchen's real workflow, so each card moves left to right. */
@Component({
  selector: 'app-orders',
  imports: [FormsModule, OrderTicket, OrderComposer, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './orders.page.html',
  styleUrl: './orders.page.scss',
})
export class OrdersPage implements OnDestroy {
  private readonly ordersApi = inject(OrdersApi);
  private readonly toasts = inject(Toasts);
  private readonly auth = inject(AuthStore);
  protected readonly settings = inject(SettingsStore);
  protected readonly clock = nowSignal(30000);
  protected readonly columns = COLUMNS;

  private readonly orders = signal<Order[]>([]);
  protected readonly type = signal<'all' | 'table' | 'takeaway'>('all');
  protected readonly takeaway = signal(false);
  protected readonly cancelling = signal<Order | null>(null);
  protected reason = '';
  protected readonly canTakeOrders = computed(() => this.auth.hasRole('Admin', 'Manager', 'Waiter'));

  /** Today's orders of the chosen type: what the board shows and what an export contains. */
  private readonly todays = computed(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return this.orders().filter((o) =>
      Date.parse(o.placedAt) >= today.getTime() &&
      (this.type() === 'all' ? true : this.type() === 'takeaway' ? o.type === 'Takeaway' : o.type !== 'Takeaway'));
  });

  protected readonly byColumn = computed(() => {
    const filtered = this.todays();
    const now = this.clock.now();
    const result: Record<string, Order[]> = {};
    for (const c of COLUMNS) {
      const inColumn = filtered.filter((o) => c.statuses.includes(o.status));
      // Live columns put the most overdue ticket on top; the served column reads newest first.
      result[c.key] = c.key === 'done'
        ? inColumn.sort((a, b) => b.placedAt.localeCompare(a.placedAt))
        : byUrgency(inColumn, now);
    }
    return result;
  });

  constructor() {
    void this.load();
    inject(Realtime).onChange(inject(DestroyRef), () => void this.load());
  }

  ngOnDestroy() {
    this.clock.stop();
  }

  private async load() {
    try {
      // The board covers today only: ask the server for today's orders instead of downloading the history.
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const page = await this.ordersApi.list({ from: today.toISOString(), pageSize: 200 });
      this.orders.set(page.items);
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  protected async advance(o: Order, status: OrderStatus) {
    try {
      const updated = await this.ordersApi.changeStatus(o.id, status);
      this.orders.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  protected readonly canExport = computed(() => this.auth.hasRole('Admin', 'Manager') && this.todays().length > 0);

  /** Downloads today's orders as a spreadsheet, with a totals row, for end-of-day cash-up. */
  protected exportCsv() {
    const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    downloadCsv(ordersFileName(), ordersToCsv(this.todays(), time));
    this.toasts.show(`Exported ${this.todays().length} ${this.todays().length === 1 ? 'order' : 'orders'}`);
  }

  protected askCancel(o: Order) {
    this.reason = '';
    this.cancelling.set(o);
  }

  protected async cancel(o: Order) {
    this.cancelling.set(null);
    try {
      await this.ordersApi.changeStatus(o.id, 'Cancelled', this.reason.trim());
      this.toasts.show(`Order #${o.number} cancelled`);
      await this.load();
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  protected placed(o: Order) {
    this.takeaway.set(false);
    this.toasts.show(`Takeaway #${o.number} sent to the kitchen`);
    void this.load();
  }
}
