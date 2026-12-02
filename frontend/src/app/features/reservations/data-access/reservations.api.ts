import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/http/api-client';
import { CreateReservation, Reservation, ReservationStatus } from '@shared/models';

@Injectable({ providedIn: 'root' })
export class ReservationsApi {
  private readonly api = inject(ApiClient);

  list = (from?: string, to?: string, status?: ReservationStatus) => this.api.get<Reservation[]>('/reservations', { from, to, status });
  create = (body: CreateReservation) => this.api.post<Reservation>('/reservations', body);
  changeStatus = (id: string, status: ReservationStatus, tableId?: string | null) =>
    this.api.patch<Reservation>(`/reservations/${id}/status`, { status, tableId: tableId ?? null });
}
