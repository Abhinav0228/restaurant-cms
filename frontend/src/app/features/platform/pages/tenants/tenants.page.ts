import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthStore } from '@core/auth';
import { ApiError, errorMessage } from '@core/http/api-error';
import { Toasts } from '@core/ui/toasts';
import { CreateTenant, PLANS, Tenant, TenantPlan } from '@shared/models';
import { Icon } from '@shared/ui/icon/icon';
import { ThemeToggle } from '@shared/ui/theme-toggle/theme-toggle';
import { PlatformApi } from '../../data-access/platform.api';

const blank = (): CreateTenant => ({
  slug: '', name: '', plan: 'Starter', ownerEmail: '', ownerName: '', ownerPassword: '',
  timeZoneId: 'Asia/Kolkata', currency: 'INR', withSampleData: true,
});

/** Turns "Blue Door Café" into "blue-door-cafe" for the restaurant's web address. */
export function slugify(name: string) {
  return name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

/** Platform console: every restaurant using the product, onboarding new ones, plans and suspensions. */
@Component({
  selector: 'app-tenants',
  imports: [FormsModule, RouterLink, Icon, ThemeToggle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tenants.page.html',
  styleUrl: './tenants.page.scss',
})
export class TenantsPage {
  private readonly api = inject(PlatformApi);
  private readonly toasts = inject(Toasts);
  protected readonly auth = inject(AuthStore);
  protected readonly plans = PLANS;

  protected readonly tenants = signal<Tenant[]>([]);
  protected readonly loading = signal(true);
  protected readonly query = signal('');
  protected readonly creating = signal(false);
  protected readonly saving = signal(false);
  protected readonly formError = signal<ApiError | null>(null);
  protected form = blank();
  /** Once the operator edits the address by hand, stop deriving it from the name. */
  private slugTouched = false;

  protected readonly shown = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.tenants().filter((t) => !q || t.name.toLowerCase().includes(q) || t.slug.includes(q));
  });
  protected readonly activeCount = computed(() => this.tenants().filter((t) => t.status === 'Active').length);

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      const list = await this.api.tenants();
      this.tenants.set(list.sort((a, b) => a.name.localeCompare(b.name)));
    } catch (e) {
      this.toasts.error(errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  protected openCreate() {
    this.form = blank();
    this.slugTouched = false;
    this.formError.set(null);
    this.creating.set(true);
  }

  protected nameChanged(name: string) {
    this.form.name = name;
    if (!this.slugTouched) this.form.slug = slugify(name);
  }

  protected slugChanged(slug: string) {
    this.slugTouched = true;
    this.form.slug = slug.toLowerCase();
  }

  /** Errors that don't belong to a single field (e.g. the address is taken, or the server is down). */
  protected readonly generalError = computed(() => {
    const e = this.formError();
    if (!e) return null;
    const shownByField = ['name', 'slug', 'ownerEmail', 'ownerPassword'].some((f) => e.field(f));
    return shownByField ? null : e.message;
  });

  protected fieldError(name: string) {
    return this.formError()?.field(name) ?? null;
  }

  protected async create() {
    this.saving.set(true);
    this.formError.set(null);
    try {
      const created = await this.api.createTenant({ ...this.form, slug: this.form.slug.trim(), ownerEmail: this.form.ownerEmail.trim() });
      this.tenants.update((l) => [...l, created].sort((a, b) => a.name.localeCompare(b.name)));
      this.creating.set(false);
      this.toasts.show(`${created.name} is ready. The owner can sign in now.`);
    } catch (e) {
      this.formError.set(ApiError.from(e));
    } finally {
      this.saving.set(false);
    }
  }

  protected async changePlan(t: Tenant, plan: TenantPlan) {
    await this.update(t, { plan, status: t.status }, `${t.name} moved to ${plan}`);
  }

  protected async toggleSuspended(t: Tenant) {
    const status = t.status === 'Active' ? 'Suspended' : 'Active';
    await this.update(t, { plan: t.plan, status }, status === 'Suspended' ? `${t.name} suspended` : `${t.name} reactivated`);
  }

  private async update(t: Tenant, body: { plan: TenantPlan; status: Tenant['status'] }, done: string) {
    try {
      const updated = await this.api.updateSubscription(t.id, body);
      this.tenants.update((l) => l.map((x) => (x.id === updated.id ? updated : x)));
      this.toasts.show(done);
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  protected since = (iso: string) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}
