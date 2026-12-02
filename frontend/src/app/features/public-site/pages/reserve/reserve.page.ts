import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TenantStore } from '@core/tenant/tenant.store';
import { PublicSiteApi } from '@features/public-site/data-access/public-site.api';
import { errorMessage } from '@core/http/api-error';
import { Reservation } from '@shared/models';
import { toDateInput } from '@features/reservations/pages/reservations/reservations.page';
import { PublicFooter, PublicHeader } from '@features/public-site/ui/public-chrome/public-chrome';

const SLOTS = ['12:00', '12:30', '13:00', '13:30', '14:00', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30'];

@Component({
  selector: 'app-reserve',
  imports: [FormsModule, RouterLink, PublicHeader, PublicFooter],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reserve.page.html',
  styleUrl: './reserve.page.scss',
})
export class ReservePage {
  protected readonly tenant = inject(TenantStore);
  private readonly siteApi = inject(PublicSiteApi);
  protected readonly sizes = [1, 2, 3, 4, 5, 6, 7, 8];
  protected readonly slots = SLOTS;
  protected readonly today = toDateInput(new Date());
  protected party = 2;
  protected date = toDateInput(new Date(Date.now() + 86400000));
  protected time = '20:00';
  protected name = '';
  protected phone = '';
  protected email = '';
  protected notes = '';
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly done = signal<Reservation | null>(null);

  protected when = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

  protected async submit() {
    this.busy.set(true);
    this.error.set(null);
    try {
      const r = await this.siteApi.requestReservation({
        guestName: this.name, phone: this.phone, email: this.email || null, partySize: this.party,
        reservedFor: new Date(`${this.date}T${this.time}:00`).toISOString(), notes: this.notes || null,
      });
      this.done.set(r);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
