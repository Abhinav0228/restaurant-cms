import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ReservationsApi } from '@features/reservations/data-access/reservations.api';
import { TablesApi } from '@features/floor/data-access/tables.api';
import { errorMessage } from '@core/http/api-error';
import { Reservation, ReservationStatus, Table } from '@shared/models';
import { Realtime } from '@core/realtime/realtime.service';
import { Toasts } from '@core/ui/toasts';
import { Icon } from '@shared/ui/icon/icon';
import { buildWeek, holdsTable, weekDates, weekRange } from '@features/reservations/utils/week';

const STATUS: Record<ReservationStatus, string> = {
  Requested: 'Waiting for reply', Confirmed: 'Confirmed', Seated: 'Seated', Completed: 'Done', Cancelled: 'Cancelled', NoShow: 'No-show',
};

/** Bookings by day, or a week at a glance. Confirming schedules the reminder job; no-shows are released automatically 20 minutes after. */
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
  /** Day list for running service, week grid for planning ahead. */
  protected readonly view = signal<'day' | 'week'>('day');
  protected readonly list = signal<Reservation[]>([]);
  protected readonly today = toDateInput(new Date());
  protected readonly week = computed(() => buildWeek(this.list(), this.day()));
  private readonly tables = signal<Table[]>([]);
  protected readonly adding = signal(false);
  protected readonly error = signal<string | null>(null);
  protected tablePick: Record<string, string | undefined> = {};
  protected form = { guestName: '', phone: '', date: toDateInput(new Date()), time: '20:00', partySize: 2, notes: '' };

  protected readonly covers = computed(() => this.list().filter(holdsTable).reduce((s, r) => s + r.partySize, 0));
  protected readonly dayLabel = computed(() => {
    if (this.view() === 'week') {
      const [mon, , , , , , sun] = weekDates(this.day());
      const fmt = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString([], { day: 'numeric', month: 'short' });
      return mon <= this.today && this.today <= sun ? 'This week' : `${fmt(mon)} to ${fmt(sun)}`;
    }
    if (this.day() === this.today) return 'Today';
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

  /** Steps a day at a time in the day view and a week at a time in the week view. */
  protected shift(step: number) {
    const d = new Date(this.day() + 'T12:00:00');
    d.setDate(d.getDate() + step * (this.view() === 'week' ? 7 : 1));
    this.setDay(toDateInput(d));
  }

  protected setView(v: 'day' | 'week') {
    if (this.view() === v) return;
    this.view.set(v);
    void this.load();
  }

  /** From the week grid: open one day's list to confirm, seat or cancel. */
  protected openDay(date: string) {
    this.view.set('day');
    this.setDay(date);
  }

  protected weekday = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString([], { weekday: 'short' });
  protected dayNum = (d: string) => new Date(d + 'T12:00:00').getDate();
  protected hourLabel = (h: number) => {
    const d = new Date();
    d.setHours(h, 0, 0, 0);
    return d.toLocaleTimeString([], { hour: 'numeric' });
  };
  protected coverPct = (covers: number) => (this.week().maxCovers ? (covers / this.week().maxCovers) * 100 : 0);

  private async load() {
    let from: string;
    let to: string;
    if (this.view() === 'week') {
      ({ from, to } = weekRange(this.day()));
    } else {
      const start = new Date(this.day() + 'T00:00:00');
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      from = start.toISOString();
      to = end.toISOString();
    }
    try {
      this.list.set(await this.reservationsApi.list(from, to));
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
