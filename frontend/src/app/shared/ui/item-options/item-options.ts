import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MenuItem, ModifierGroup } from '@shared/models';
import { MoneyPipe } from '@shared/pipes';
import { unitPrice } from '@shared/cart/cart';
import { Icon } from '@shared/ui/icon/icon';

export interface ItemChoice {
  item: MenuItem;
  optionIds: string[];
  quantity: number;
  notes: string | null;
}

/** Choose modifiers, quantity and a note for one item before adding it to a cart. */
@Component({
  selector: 'app-item-options',
  imports: [FormsModule, MoneyPipe, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './item-options.html',
  styleUrl: './item-options.scss',
})
export class ItemOptions {
  readonly item = input.required<MenuItem>();
  readonly currency = input('INR');
  readonly done = output<ItemChoice>();
  readonly cancel = output<void>();

  protected readonly picked = signal<string[]>([]);
  protected readonly qty = signal(1);
  protected readonly notes = signal('');

  protected readonly valid = computed(() => this.item().modifierGroups.every((g) => {
    const n = this.countIn(g);
    return n >= g.minSelect && n <= g.maxSelect;
  }));
  protected readonly total = computed(() => unitPrice(this.item(), this.picked()) * this.qty());

  protected rule(g: ModifierGroup) {
    if (g.minSelect === 1 && g.maxSelect === 1) return 'Choose 1';
    if (g.minSelect === 0) return g.maxSelect === 1 ? 'Optional' : `Optional, up to ${g.maxSelect}`;
    return `Choose ${g.minSelect}–${g.maxSelect}`;
  }

  protected countIn(g: ModifierGroup) {
    return g.options.filter((o) => this.picked().includes(o.id)).length;
  }

  protected toggle(g: ModifierGroup, optionId: string) {
    this.picked.update((p) => {
      if (g.maxSelect === 1) return [...p.filter((id) => !g.options.some((o) => o.id === id)), optionId];
      return p.includes(optionId) ? p.filter((id) => id !== optionId) : [...p, optionId];
    });
  }

  protected confirm() {
    this.done.emit({ item: this.item(), optionIds: this.picked(), quantity: this.qty(), notes: this.notes().trim() || null });
  }
}
