import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { OrdersApi } from '@features/orders/data-access/orders.api';
import { TablesApi } from '@features/floor/data-access/tables.api';
import { errorMessage } from '@core/http/api-error';
import { Order, Table, TableStatus } from '@shared/models';
import { Realtime } from '@core/realtime/realtime.service';
import { ElapsedPipe, MoneyPipe } from '@shared/pipes';
import { SettingsStore } from '@features/settings/data-access/settings.store';
import { Toasts } from '@core/ui/toasts';
import { nowSignal } from '@shared/utils/format';
import { TableShape } from '@features/floor/ui/table-shape/table-shape';
import { TableSheet } from '@features/floor/ui/table-sheet/table-sheet';

const STATUS_TEXT: Record<TableStatus, string> = { Free: 'Free', Occupied: 'Seated', Reserved: 'Reserved', Cleaning: 'Needs clearing' };

@Component({
  selector: 'app-floor',
  imports: [TableShape, TableSheet, MoneyPipe, ElapsedPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './floor.page.html',
  styleUrl: './floor.page.scss',
})
export class FloorPage implements OnDestroy {
  private readonly ordersApi = inject(OrdersApi);
  private readonly tablesApi = inject(TablesApi);
  private readonly toasts = inject(Toasts);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly settings = inject(SettingsStore);
  protected readonly clock = nowSignal(30000);

  protected readonly tables = signal<Table[]>([]);
  private readonly activeOrders = signal<Order[]>([]);
  protected readonly loading = signal(true);
  protected readonly area = signal<string | null>(null);
  protected readonly selectedId = signal<string | null>(this.route.snapshot.queryParamMap.get('table'));

  protected readonly areas = computed(() => [...new Set(this.tables().map((t) => t.area))]);
  protected readonly grouped = computed(() =>
    this.areas()
      .filter((a) => !this.area() || a === this.area())
      .map((area) => {
        const tables = this.tables().filter((t) => t.area === area && t.isActive);
        return { area, tables, cols: Math.max(2, ...tables.map((t) => t.gridX + 1)) };
      }),
  );
  protected readonly counts = computed(() => {
    const c: Record<TableStatus, number> = { Free: 0, Occupied: 0, Reserved: 0, Cleaning: 0 };
    for (const t of this.tables()) c[t.status]++;
    return c;
  });
  /** Per table: orders waiting for staff (new QR orders, ready to carry out, or late). */
  protected readonly attention = computed(() => {
    const m = new Map<string, number>();
    for (const o of this.activeOrders())
      if (o.tableId && (o.status === 'Pending' || o.status === 'Ready' || o.isDelayed)) m.set(o.tableId, (m.get(o.tableId) ?? 0) + 1);
    return m;
  });
  protected readonly attentionTotal = computed(() => [...this.attention().values()].reduce((a, b) => a + b, 0));

  constructor() {
    void this.reload();
    inject(Realtime).onChange(inject(DestroyRef), () => void this.reload());
  }

  ngOnDestroy() {
    this.clock.stop();
  }

  protected statusText = (s: TableStatus) => STATUS_TEXT[s];

  async reload() {
    try {
      const [tables, orders] = await Promise.all([this.tablesApi.floor(), this.ordersApi.active()]);
      this.tables.set(tables);
      this.activeOrders.set(orders);
    } catch (e) {
      this.toasts.error(errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  protected open(t: Table) {
    this.selectedId.set(t.id);
    void this.router.navigate([], { queryParams: { table: t.id }, replaceUrl: true });
  }

  protected close() {
    this.selectedId.set(null);
    void this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }
}
