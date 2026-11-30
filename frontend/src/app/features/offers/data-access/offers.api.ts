import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/http/api-client';
import { Offer, SaveOffer } from '@shared/models';

@Injectable({ providedIn: 'root' })
export class OffersApi {
  private readonly api = inject(ApiClient);

  list = () => this.api.get<Offer[]>('/offers');
  create = (body: SaveOffer) => this.api.post<Offer>('/offers', body);
  update = (id: string, body: SaveOffer) => this.api.put<Offer>(`/offers/${id}`, body);
  remove = (id: string) => this.api.delete(`/offers/${id}`);
}
