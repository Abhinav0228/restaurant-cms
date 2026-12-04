import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, computed, inject, signal } from '@angular/core';
import { OrdersApi } from '@features/orders/data-access/orders.api';
import { errorMessage } from '@core/http/api-error';
import { Order, OrderStatus } from '@shared/models';
import { Realtime } from '@core/realtime/realtime.service';
import { ElapsedPipe } from '@shared/pipes';
import { Toasts } from '@core/ui/toasts';
import { nowSignal } from '@shared/utils/format';
import { Icon } from '@shared/ui/icon/icon';

/**
 * Kitchen display: big, high-contrast tickets in the order they came in. One tap moves a ticket on.
 * Prices are hidden; item counts and notes are what matter at the pass.
 */
@Component({
  selector: 'app-kitchen',
  imports: [ElapsedPipe, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kitchen.page.html',
  styleUrl: './kitchen.page.scss',
})
export class KitchenPage implements OnDestroy {
  private readonly ordersApi = inject(OrdersApi);
  private readonly toasts = inject(Toasts);
  protected readonly clock = nowSignal(15000);
  private readonly orders = signal<Order[]>([]);
  protected readonly view = signal<'queue' | 'ready'>('queue');

  protected readonly queue = computed(() =>
    this.orders().filter((o) => ['Pending', 'Accepted', 'Preparing'].includes(o.status)).sort((a, b) => a.placedAt.localeCompare(b.placedAt)));
  protected readonly ready = computed(() =>
    this.orders().filter((o) => o.status === 'Ready').sort((a, b) => (a.readyAt ?? '').localeCompare(b.readyAt ?? '')));

  constructor() {
    void this.load();
    inject(Realtime).onChange(inject(DestroyRef), () => void this.load(), 100);
  }

  ngOnDestroy() {
    this.clock.stop();
  }

  private async load() {
    try {
      this.orders.set(await this.ordersApi.active());
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  protected late(o: Order) {
    if (o.isDelayed) return true;
    if (o.status !== 'Preparing' && o.status !== 'Accepted') return false;
    const start = Date.parse(o.preparingAt ?? o.acceptedAt ?? o.placedAt);
    return this.clock.now() - start > (o.expectedPrepMinutes + 5) * 60000;
  }

  protected step(o: Order): { status: OrderStatus; label: string } | null {
    switch (o.status) {
      case 'Pending':
      case 'Accepted': return { status: 'Preparing', label: 'Start cooking' };
      case 'Preparing': return { status: 'Ready', label: 'Ready for pickup' };
      case 'Ready': return { status: 'Served', label: 'Picked up' };
      default: return null;
    }
  }

  protected async move(o: Order, status: OrderStatus) {
    try {
      const updated = await this.ordersApi.changeStatus(o.id, status);
      this.orders.update((l) => l.map((x) => (x.id === updated.id ? updated : x)).filter((x) => ['Pending', 'Accepted', 'Preparing', 'Ready'].includes(x.status)));
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }
}
