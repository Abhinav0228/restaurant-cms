import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { OffersApi } from '@features/offers/data-access/offers.api';
import { errorMessage } from '@core/http/api-error';
import { Offer } from '@shared/models';
import { Toasts } from '@core/ui/toasts';
import { Icon } from '@shared/ui/icon/icon';

const local = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Time-boxed discounts. A background job switches each offer on and off at its start and end. */
@Component({
  selector: 'app-offers',
  imports: [FormsModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './offers.page.html',
  styleUrl: './offers.page.scss',
})
export class OffersPage {
  private readonly offersApi = inject(OffersApi);
  private readonly toasts = inject(Toasts);
  protected readonly offers = signal<Offer[]>([]);
  protected readonly editing = signal<{ id: string | null } | null>(null);
  protected readonly error = signal<string | null>(null);
  protected form = { title: '', description: '', discountPercent: 10, startsAt: '', endsAt: '', isEnabled: true };

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      this.offers.set(await this.offersApi.list());
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  protected isPast = (o: Offer) => Date.parse(o.endsAt) < Date.now();
  protected range(o: Offer) {
    const f = (iso: string) => new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    return `${f(o.startsAt)} to ${f(o.endsAt)}`;
  }

  protected edit(o: Offer | null) {
    this.error.set(null);
    const start = new Date();
    start.setMinutes(0, 0, 0);
    const end = new Date(start.getTime() + 7 * 86400000);
    this.form = {
      title: o?.title ?? '', description: o?.description ?? '', discountPercent: o?.discountPercent ?? 10,
      startsAt: local(o?.startsAt ?? start.toISOString()), endsAt: local(o?.endsAt ?? end.toISOString()), isEnabled: o?.isEnabled ?? true,
    };
    this.editing.set({ id: o?.id ?? null });
  }

  protected async save() {
    const id = this.editing()?.id;
    const body = {
      title: this.form.title, description: this.form.description || null, discountPercent: Number(this.form.discountPercent),
      startsAt: new Date(this.form.startsAt).toISOString(), endsAt: new Date(this.form.endsAt).toISOString(), isEnabled: this.form.isEnabled,
    };
    try {
      if (id) await this.offersApi.update(id, body);
      else await this.offersApi.create(body);
      this.editing.set(null);
      this.toasts.show('Offer saved');
      await this.load();
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  protected async remove(id: string) {
    try {
      await this.offersApi.remove(id);
      this.editing.set(null);
      this.toasts.show('Offer deleted');
      await this.load();
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }
}
