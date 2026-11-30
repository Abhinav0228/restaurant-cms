import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/http/api-client';
import { Category, MenuItem, SaveCategory, SaveMenuItem } from '@shared/models';

/** Staff endpoints for categories and dishes. */
@Injectable({ providedIn: 'root' })
export class MenuApi {
  private readonly api = inject(ApiClient);

  categories = () => this.api.get<Category[]>('/menu/categories');
  createCategory = (body: SaveCategory) => this.api.post<Category>('/menu/categories', body);
  updateCategory = (id: string, body: SaveCategory) => this.api.put<Category>(`/menu/categories/${id}`, body);
  deleteCategory = (id: string) => this.api.delete(`/menu/categories/${id}`);
  reorderCategories = (orderedIds: string[]) => this.api.put<void>('/menu/categories/order', { orderedIds });

  items = (categoryId?: string | null, search?: string | null) => this.api.get<MenuItem[]>('/menu/items', { categoryId, search });
  item = (id: string) => this.api.get<MenuItem>(`/menu/items/${id}`);
  createItem = (body: SaveMenuItem) => this.api.post<MenuItem>('/menu/items', body);
  updateItem = (id: string, body: SaveMenuItem) => this.api.put<MenuItem>(`/menu/items/${id}`, body);
  deleteItem = (id: string) => this.api.delete(`/menu/items/${id}`);
  setAvailability = (id: string, isAvailable: boolean) => this.api.patch<MenuItem>(`/menu/items/${id}/availability`, { isAvailable });
}
