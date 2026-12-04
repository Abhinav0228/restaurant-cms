import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MenuApi } from '@features/menu/data-access/menu.api';
import { errorMessage } from '@core/http/api-error';
import { Category, DIETARY_TAGS, MenuItem, SaveCategory } from '@shared/models';
import { MoneyPipe } from '@shared/pipes';
import { SettingsStore } from '@features/settings/data-access/settings.store';
import { Toasts } from '@core/ui/toasts';
import { formatTimeOfDay } from '@shared/utils/format';
import { Icon } from '@shared/ui/icon/icon';
import { ItemEditor } from '@features/menu/ui/item-editor/item-editor';

@Component({
  selector: 'app-menu-admin',
  imports: [FormsModule, MoneyPipe, Icon, ItemEditor, CdkDropList, CdkDrag, CdkDragHandle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './menu-admin.page.html',
  styleUrl: './menu-admin.page.scss',
})
export class MenuAdminPage {
  private readonly menuApi = inject(MenuApi);
  private readonly toasts = inject(Toasts);
  protected readonly settings = inject(SettingsStore);

  protected readonly categories = signal<Category[]>([]);
  protected readonly items = signal<MenuItem[]>([]);
  protected readonly loading = signal(true);
  protected readonly selected = signal<string | null>(null);
  protected readonly query = signal('');
  protected readonly editingItem = signal<{ item: MenuItem | null } | null>(null);
  protected readonly editingCat = signal<{ id: string | null } | null>(null);
  protected readonly catError = signal<string | null>(null);
  protected catForm = { name: '', description: '', availableFrom: '', availableUntil: '', isActive: true };

  protected readonly visible = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.items().filter((i) => (!this.selected() || i.categoryId === this.selected()) && (!q || i.name.toLowerCase().includes(q)));
  });

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      const [cats, items] = await Promise.all([this.menuApi.categories(), this.menuApi.items()]);
      this.categories.set(cats);
      this.items.set(items);
    } catch (e) {
      this.toasts.error(errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  protected catName = (id: string) => this.categories().find((c) => c.id === id)?.name ?? '';
  protected tag = (t: string) => DIETARY_TAGS.find((d) => d.value === t)?.label ?? t;
  protected time = formatTimeOfDay;

  protected newItem() {
    this.editingItem.set({ item: null });
  }

  protected editItem(i: MenuItem) {
    this.editingItem.set({ item: i });
  }

  protected afterSave() {
    this.editingItem.set(null);
    void this.load();
  }

  protected async toggle(i: MenuItem) {
    const next = !i.isAvailable;
    this.items.update((l) => l.map((x) => (x.id === i.id ? { ...x, isAvailable: next } : x)));
    try {
      await this.menuApi.setAvailability(i.id, next);
      this.toasts.show(next ? `${i.name} is back on sale` : `${i.name} marked sold out`);
    } catch (e) {
      this.items.update((l) => l.map((x) => (x.id === i.id ? { ...x, isAvailable: !next } : x)));
      this.toasts.error(errorMessage(e));
    }
  }

  protected async reorder(ev: CdkDragDrop<Category[]>) {
    const list = [...this.categories()];
    moveItemInArray(list, ev.previousIndex, ev.currentIndex);
    this.categories.set(list);
    try {
      await this.menuApi.reorderCategories(list.map((c) => c.id));
    } catch (e) {
      this.toasts.error(errorMessage(e));
      void this.load();
    }
  }

  protected editCategory(c: Category | null) {
    this.catError.set(null);
    this.catForm = {
      name: c?.name ?? '',
      description: c?.description ?? '',
      availableFrom: c?.availableFrom?.slice(0, 5) ?? '',
      availableUntil: c?.availableUntil?.slice(0, 5) ?? '',
      isActive: c?.isActive ?? true,
    };
    this.editingCat.set({ id: c?.id ?? null });
  }

  protected async saveCategory() {
    const id = this.editingCat()?.id;
    const body: SaveCategory = {
      name: this.catForm.name,
      description: this.catForm.description || null,
      isActive: this.catForm.isActive,
      availableFrom: this.catForm.availableFrom ? `${this.catForm.availableFrom}:00` : null,
      availableUntil: this.catForm.availableUntil ? `${this.catForm.availableUntil}:00` : null,
    };
    try {
      const saved = id ? await this.menuApi.updateCategory(id, body) : await this.menuApi.createCategory(body);
      this.editingCat.set(null);
      this.toasts.show(id ? 'Section saved' : `Section “${saved.name}” added`);
      if (!id) this.selected.set(saved.id);
      await this.load();
    } catch (e) {
      this.catError.set(errorMessage(e));
    }
  }

  protected async deleteCategory(id: string) {
    try {
      await this.menuApi.deleteCategory(id);
      this.editingCat.set(null);
      if (this.selected() === id) this.selected.set(null);
      this.toasts.show('Section deleted');
      await this.load();
    } catch (e) {
      this.catError.set(errorMessage(e));
    }
  }
}
