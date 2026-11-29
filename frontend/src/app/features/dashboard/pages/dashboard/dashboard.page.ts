import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DashboardApi } from '@features/dashboard/data-access/dashboard.api';
import { OrdersApi } from '@features/orders/data-access/orders.api';
import { errorMessage } from '@core/http/api-error';
import { AuthStore } from '@core/auth';
import { Dashboard, Order, OrderStatus } from '@shared/models';
import { Realtime } from '@core/realtime/realtime.service';
import { MoneyPipe } from '@shared/pipes';
import { SettingsStore } from '@features/settings/data-access/settings.store';
import { Toasts } from '@core/ui/toasts';
import { nowSignal } from '@shared/utils/format';
import { OrderTicket } from '@shared/ui/order-ticket/order-ticket';

@Component({
  selector: 'app-dashboard',
  imports: [MoneyPipe, OrderTicket, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage implements OnDestroy {
  private readonly dashboardApi = inject(DashboardApi);
  private readonly ordersApi = inject(OrdersApi);
  private readonly toasts = inject(Toasts);
  private readonly auth = inject(AuthStore);
  private readonly settings = inject(SettingsStore);
  private readonly router = inject(Router);
  protected readonly clock = nowSignal(30000);
  protected readonly d = signal<Dashboard | null>(null);
  private readonly active = signal<Order[]>([]);
  protected readonly cur = computed(() => this.settings.currency());

  protected readonly waiting = computed(() =>
    this.active().filter((o) => o.status === 'Pending' || o.status === 'Ready' || o.isDelayed).slice(0, 6),
  );
  protected readonly firstName = computed(() => (this.auth.user()?.fullName ?? '').split(' ')[0]);
  protected readonly greeting = computed(() => {
    const h = new Date(this.clock.now()).getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });
  private readonly max = computed(() => Math.max(1, ...(this.d()?.last7Days ?? []).map((p) => p.revenue)));

  constructor() {
    void this.load();
    inject(Realtime).onChange(inject(DestroyRef), () => void this.load(), 400);
  }

  ngOnDestroy() {
    this.clock.stop();
  }

  private async load() {
    try {
      const [d, active] = await Promise.all([this.dashboardApi.today(), this.ordersApi.active()]);
      this.d.set(d);
      this.active.set(active);
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  protected async advance(o: Order, status: OrderStatus) {
    try {
      await this.ordersApi.changeStatus(o.id, status);
      await this.load();
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  protected openFloor(o: Order) {
    void (o.tableId
      ? this.router.navigate(['/admin/floor'], { queryParams: { table: o.tableId } })
      : this.router.navigate(['/admin/orders']));
  }

  protected pct = (v: number) => Math.max(2, (v / this.max()) * 100);
  protected day = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString([], { weekday: 'short' });
  protected short = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : `${Math.round(v)}`);
}
