import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DashboardApi } from '@features/dashboard/data-access/dashboard.api';
import { OrdersApi } from '@features/orders/data-access/orders.api';
import { ReservationsApi } from '@features/reservations/data-access/reservations.api';
import { errorMessage } from '@core/http/api-error';
import { AuthStore } from '@core/auth';
import { Dashboard, Order, OrderStatus, Reservation, SalesRange } from '@shared/models';
import { Realtime } from '@core/realtime/realtime.service';
import { MoneyPipe } from '@shared/pipes';
import { SettingsStore } from '@features/settings/data-access/settings.store';
import { Toasts } from '@core/ui/toasts';
import { nowSignal } from '@shared/utils/format';
import { OrderTicket } from '@shared/ui/order-ticket/order-ticket';
import { RANGES, RangeDays, change, changeText } from '@features/dashboard/utils/compare';
import { arrivals, telHref, whenText } from '@features/dashboard/utils/arrivals';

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
  private readonly reservationsApi = inject(ReservationsApi);
  private readonly toasts = inject(Toasts);
  private readonly auth = inject(AuthStore);
  private readonly settings = inject(SettingsStore);
  private readonly router = inject(Router);
  protected readonly clock = nowSignal(30000);
  protected readonly d = signal<Dashboard | null>(null);
  private readonly active = signal<Order[]>([]);
  private readonly bookings = signal<Reservation[]>([]);
  /** Today's guests still to arrive (or a little late), soonest first; re-sorted as the clock ticks. */
  protected readonly arriving = computed(() => arrivals(this.bookings(), this.clock.now()));
  protected readonly cur = computed(() => this.settings.currency());

  protected readonly waiting = computed(() =>
    this.active().filter((o) => o.status === 'Pending' || o.status === 'Ready' || o.isDelayed).slice(0, 6),
  );
  protected readonly firstName = computed(() => (this.auth.user()?.fullName ?? '').split(' ')[0]);
  protected readonly greeting = computed(() => {
    const h = new Date(this.clock.now()).getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });
  protected readonly ranges = RANGES;
  /** 1 = today (live); 7 or 30 = the sales report for that many days, today included. */
  protected readonly range = signal<RangeDays>(1);
  protected readonly sales = signal<SalesRange | null>(null);

  /** Bars for the chart: the week so far on "today", otherwise every day of the chosen range. */
  protected readonly points = computed(() =>
    this.range() === 1 ? (this.d()?.last7Days ?? []) : (this.sales()?.daily ?? []));
  /**
   * How the chosen period's takings compare with the period before ("up 12% on the 7 days before").
   * Not shown for today alone: a day still in service would always look down on a finished one.
   */
  protected readonly trend = computed(() => {
    const s = this.sales();
    if (!s || this.range() === 1 || s.days !== this.range()) return null;
    const c = change(s.revenue, s.previousRevenue);
    return { ...c, text: changeText(c, s.days) };
  });
  private readonly max = computed(() => Math.max(1, ...this.points().map((p) => p.revenue)));

  constructor() {
    void this.load();
    inject(Realtime).onChange(inject(DestroyRef), () => void this.load(), 400);
  }

  ngOnDestroy() {
    this.clock.stop();
  }

  protected setRange(days: RangeDays) {
    if (this.range() === days) return;
    this.range.set(days);
    void this.loadSales();
  }

  private async load() {
    try {
      const [d, active] = await Promise.all([this.dashboardApi.today(), this.ordersApi.active(), this.loadSales(), this.loadBookings()]);
      this.d.set(d);
      this.active.set(active);
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  /** Today's bookings for the arrivals list. If they can't be loaded the list stays empty and the rest still shows. */
  private async loadBookings() {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    try {
      this.bookings.set(await this.reservationsApi.list(start.toISOString(), end.toISOString()));
    } catch {
      this.bookings.set([]);
    }
  }

  /** The comparison is a nice-to-have: if the report fails the live figures still show. */
  private async loadSales() {
    const days = this.range();
    if (days === 1) {
      this.sales.set(null);
      return;
    }
    try {
      const s = await this.dashboardApi.sales(days);
      if (this.range() === days) this.sales.set(s);
    } catch {
      if (this.range() === days) this.sales.set(null);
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
  protected when = whenText;
  protected tel = telHref;
  protected time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  protected day = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString([], { weekday: 'short' });
  protected date = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString([], { day: 'numeric', month: 'short' });
  /** On a 30-day chart only every seventh bar (and today) is labelled, so the labels stay readable. */
  protected labelled = (i: number, count: number) => count <= 7 || i === count - 1 || (count - 1 - i) % 7 === 0;
  protected short = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : `${Math.round(v)}`);
}
