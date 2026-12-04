import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ReservationsApi } from '@features/reservations/data-access/reservations.api';
import { TablesApi } from '@features/floor/data-access/tables.api';
import { errorMessage } from '@core/http/api-error';
import { Reservation, ReservationStatus, Table } from '@shared/models';
import { Realtime } from '@core/realtime/realtime.service';
import { Toasts } from '@core/ui/toasts';
import { Icon } from '@shared/ui/icon/icon';

const STATUS: Record<ReservationStatus, string> = {
  Requested: 'Waiting for reply', Confirmed: 'Confirmed', Seated: 'Seated', Completed: 'Done', Cancelled: 'Cancelled', NoShow: 'No-show',
};

/** Bookings by day. Confirming schedules the reminder job; no-shows are released automatically 20 minutes after. */
@Component({
  selector: 'app-reservations',
  imports: [FormsModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reservations.page.html',
  styleUrl: './reservations.page.scss',
})
export class ReservationsPage {
  private readonly reservationsApi = inject(ReservationsApi);
  private readonly tablesApi = inject(TablesApi);
  private readonly toasts = inject(Toasts);
  protected readonly day = signal(toDateInput(new Date()));
  protected readonly list = signal<Reservation[]>([]);
  private readonly tables = signal<Table[]>([]);
  protected readonly adding = signal(false);
  protected readonly error = signal<string | null>(null);
  protected tablePick: Record<string, string | undefined> = {};
  protected form = { guestName: '', phone: '', date: toDateInput(new Date()), time: '20:00', partySize: 2, notes: '' };

  protected readonly covers = computed(() => this.list().filter((r) => !['Cancelled', 'NoShow'].includes(r.status)).reduce((s, r) => s + r.partySize, 0));
  protected readonly dayLabel = computed(() => {
    const today = toDateInput(new Date());
    if (this.day() === today) return 'Today';
    return new Date(this.day() + 'T12:00:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' });
  });

  constructor() {
    void this.load();
    void this.tablesApi.floor().then((t) => this.tables.set(t)).catch(() => undefined);
    inject(Realtime).onChange(inject(DestroyRef), () => void this.load(), 300);
  }

  protected statusText = (s: ReservationStatus) => STATUS[s];
  protected time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  protected fitting = (r: Reservation) => this.tables().filter((t) => t.isActive && t.seats >= r.partySize);

  protected setDay(v: string) {
    if (!v) return;
    this.day.set(v);
    void this.load();
  }

  protected shift(days: number) {
    const d = new Date(this.day() + 'T12:00:00');
    d.setDate(d.getDate() + days);
    this.setDay(toDateInput(d));
  }

  private async load() {
    const start = new Date(this.day() + 'T00:00:00');
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    try {
      this.list.set(await this.reservationsApi.list(start.toISOString(), end.toISOString()));
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  protected async set(r: Reservation, status: ReservationStatus) {
    try {
      await this.reservationsApi.changeStatus(r.id, status, status === 'Confirmed' ? this.tablePick[r.id] ?? null : null);
      const msg: Partial<Record<ReservationStatus, string>> = {
        Confirmed: `${r.guestName} confirmed. A reminder goes out 2 hours before.`,
        Seated: `${r.guestName} seated`,
        Cancelled: 'Booking cancelled',
        NoShow: 'Marked as no-show, table released',
      };
      if (msg[status]) this.toasts.show(msg[status]!);
      await this.load();
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  protected async create() {
    this.error.set(null);
    try {
      const at = new Date(`${this.form.date}T${this.form.time}:00`);
      await this.reservationsApi.create({
        guestName: this.form.guestName, phone: this.form.phone, email: null, partySize: Number(this.form.partySize),
        reservedFor: at.toISOString(), notes: this.form.notes || null,
      });
      this.adding.set(false);
      this.toasts.show('Booking added');
      this.setDay(this.form.date);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }
}

export function toDateInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
