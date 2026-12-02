import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { OrdersApi } from '@features/orders/data-access/orders.api';
import { TablesApi } from '@features/floor/data-access/tables.api';
import { errorMessage } from '@core/http/api-error';
import { AuthStore } from '@core/auth';
import { Order, OrderStatus, TableDetail } from '@shared/models';
import { Realtime } from '@core/realtime/realtime.service';
import { ElapsedPipe, MoneyPipe } from '@shared/pipes';
import { SettingsStore } from '@features/settings/data-access/settings.store';
import { Toasts } from '@core/ui/toasts';
import { nowSignal } from '@shared/utils/format';
import { Icon } from '@shared/ui/icon/icon';
import { OrderTicket } from '@shared/ui/order-ticket/order-ticket';
import { OrderComposer } from '@features/floor/ui/order-composer/order-composer';

/**
 * Everything about one table: who is seated, every order placed at it during this visit
 * (from staff or the table's QR code), the running bill, and the actions for its current state.
 */
@Component({
  selector: 'app-table-sheet',
  imports: [FormsModule, OrderTicket, OrderComposer, MoneyPipe, ElapsedPipe, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './table-sheet.html',
  styleUrl: './table-sheet.scss',
})
export class TableSheet implements OnDestroy {
  private readonly ordersApi = inject(OrdersApi);
  private readonly tablesApi = inject(TablesApi);
  private readonly toasts = inject(Toasts);
  private readonly settings = inject(SettingsStore);
  protected readonly auth = inject(AuthStore);
  protected readonly clock = nowSignal(30000);
  private readonly destroyRef = inject(DestroyRef);

  readonly tableId = input.required<string>();
  readonly closed = output<void>();
  readonly changed = output<void>();

  protected readonly detail = signal<TableDetail | null>(null);
  protected readonly finalBill = signal<TableDetail | null>(null);
  protected readonly composing = signal(false);
  protected readonly busy = signal(false);
  protected readonly guests = signal(2);
  protected readonly cancelling = signal<Order | null>(null);
  protected cancelReason = '';
  protected readonly cur = computed(() => this.settings.currency());
  protected readonly canSettle = computed(() => {
    const d = this.detail();
    return !!d && d.orders.length > 0 && d.orders.every((o) => !['Pending', 'Accepted', 'Preparing', 'Ready'].includes(o.status));
  });

  constructor() {
    effect(() => {
      this.tableId();
      this.finalBill.set(null);
      void this.load();
    });
    inject(Realtime).onChange(this.destroyRef, () => {
      if (!this.finalBill()) void this.load();
    });
  }

  ngOnDestroy() {
    this.clock.stop();
  }

  private async load() {
    try {
      const d = await this.tablesApi.detail(this.tableId());
      this.detail.set(d);
      if (d.table.status !== 'Occupied') this.guests.set(Math.min(d.table.seats, Math.max(1, this.guests())));
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  protected async run(action: () => Promise<unknown>, success?: string) {
    this.busy.set(true);
    try {
      await action();
      if (success) this.toasts.show(success);
      if (!this.destroyRef.destroyed) this.changed.emit(); // the sheet may have been closed meanwhile
      await this.load();
    } catch (e) {
      this.toasts.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected seat() {
    const d = this.detail()!;
    return this.run(() => this.tablesApi.seat(d.table.id, this.guests(), this.auth.user()?.fullName ?? null), `${d.table.label} seated`);
  }

  protected advance(o: Order, status: OrderStatus) {
    return this.run(() => this.ordersApi.changeStatus(o.id, status));
  }

  protected cancel(o: Order) {
    this.cancelReason = '';
    this.cancelling.set(o);
  }

  protected confirmCancel(o: Order) {
    this.cancelling.set(null);
    return this.run(() => this.ordersApi.changeStatus(o.id, 'Cancelled', this.cancelReason.trim()), `Order #${o.number} cancelled`);
  }

  protected settle() {
    const d = this.detail()!;
    return this.run(async () => {
      const closed = await this.tablesApi.settle(d.table.id);
      this.finalBill.set(closed);
    }, 'Bill settled');
  }

  protected async markClean() {
    const d = this.detail()!;
    await this.run(() => this.tablesApi.markClean(d.table.id), `${d.table.label} is free`);
    this.finalBill.set(null);
  }

  protected onPlaced(o: Order) {
    this.composing.set(false);
    this.toasts.show(`Order #${o.number} sent to the kitchen`);
    this.changed.emit();
    void this.load();
  }

  protected print() {
    window.print();
  }
}
