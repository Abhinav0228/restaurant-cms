import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/http/api-client';
import { SaveTable, Table, TableDetail } from '@shared/models';

/** Floor plan: tables, their current visit and the orders placed during it. */
@Injectable({ providedIn: 'root' })
export class TablesApi {
  private readonly api = inject(ApiClient);

  floor = () => this.api.get<Table[]>('/tables');
  detail = (id: string) => this.api.get<TableDetail>(`/tables/${id}`);
  create = (body: SaveTable) => this.api.post<Table>('/tables', body);
  update = (id: string, body: SaveTable) => this.api.put<Table>(`/tables/${id}`, body);
  rotateQrKey = (id: string) => this.api.post<Table>(`/tables/${id}/qr-key`);
  remove = (id: string) => this.api.delete(`/tables/${id}`);

  seat = (id: string, guests: number, waiterName: string | null) => this.api.post<TableDetail>(`/tables/${id}/seat`, { guests, waiterName });
  settle = (id: string) => this.api.post<TableDetail>(`/tables/${id}/settle`);
  markClean = (id: string) => this.api.post<Table>(`/tables/${id}/clean`);
}
