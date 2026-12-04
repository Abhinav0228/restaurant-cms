import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { APP_CONFIG } from '@core/config/app-config';
import { OrdersApi } from '@features/orders/data-access/orders.api';
import { AuthStore } from '@core/auth';
import { MockDb } from '@core/mock/mock-db';
import { StaffRole } from '@shared/models';
import { Realtime } from '@core/realtime/realtime.service';
import { SettingsStore } from '@features/settings/data-access/settings.store';
import { Icon } from '@shared/ui/icon/icon';
import { ThemeToggle } from '@shared/ui/theme-toggle/theme-toggle';

interface NavItem {
  path: string;
  label: string;
  icon: string;
  roles: StaffRole[];
  exact?: boolean;
  badge?: () => number;
}

@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, ThemeToggle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-shell.html',
  styleUrl: './admin-shell.scss',
})
export class AdminShell {
  protected readonly auth = inject(AuthStore);
  protected readonly realtime = inject(Realtime);
  protected readonly settings = inject(SettingsStore);
  private readonly ordersApi = inject(OrdersApi);
  private readonly mock = inject(MockDb);
  protected readonly isMock = inject(APP_CONFIG).useMockApi;
  protected readonly guestSite = computed(() => ['/r', this.auth.tenant()?.slug ?? '']);
  protected readonly moreOpen = signal(false);

  /** Orders waiting for a decision (new QR orders, ready to serve). Drives the accent badge. */
  private readonly attention = signal(0);

  private readonly all: NavItem[] = [
    { path: '/admin', label: 'Today', icon: 'dashboard', roles: ['Admin', 'Manager', 'Waiter'], exact: true },
    { path: '/admin/floor', label: 'Floor', icon: 'floor', roles: ['Admin', 'Manager', 'Waiter'], badge: () => this.attention() },
    { path: '/admin/orders', label: 'Orders', icon: 'orders', roles: ['Admin', 'Manager', 'Waiter', 'Kitchen'] },
    { path: '/admin/kitchen', label: 'Kitchen', icon: 'kitchen', roles: ['Admin', 'Manager', 'Waiter', 'Kitchen'] },
    { path: '/admin/reservations', label: 'Bookings', icon: 'calendar', roles: ['Admin', 'Manager', 'Waiter'] },
    { path: '/admin/menu', label: 'Menu', icon: 'menu', roles: ['Admin', 'Manager'] },
    { path: '/admin/offers', label: 'Offers', icon: 'tag', roles: ['Admin', 'Manager'] },
    { path: '/admin/settings', label: 'Settings', icon: 'settings', roles: ['Admin', 'Manager'] },
  ];

  protected readonly nav = computed(() => {
    const role = this.auth.role();
    return this.all.filter((i) => role && i.roles.includes(role));
  });

  constructor() {
    void this.settings.load();
    void this.refreshAttention();
    this.realtime.onChange(inject(DestroyRef), () => void this.refreshAttention(), 300);
  }

  private async refreshAttention() {
    try {
      const active = await this.ordersApi.active();
      this.attention.set(active.filter((o) => o.status === 'Pending' || o.status === 'Ready').length);
    } catch {
      /* badge is best-effort */
    }
  }

  protected resetDemo() {
    this.mock.reset();
    location.reload();
  }
}
