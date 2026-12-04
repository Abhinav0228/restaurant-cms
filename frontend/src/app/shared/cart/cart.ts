import { computed, signal } from '@angular/core';
import { MenuItem, OrderLine } from '@shared/models';

export interface CartLine {
  key: string;
  item: MenuItem;
  quantity: number;
  optionIds: string[];
  notes: string | null;
}

/** Unit price of an item with the chosen modifier options. */
export function unitPrice(item: MenuItem, optionIds: string[]) {
  const extras = item.modifierGroups.flatMap((g) => g.options).filter((o) => optionIds.includes(o.id));
  return item.price + extras.reduce((s, o) => s + o.priceDelta, 0);
}

export function optionNames(item: MenuItem, optionIds: string[]) {
  return item.modifierGroups.flatMap((g) => g.options).filter((o) => optionIds.includes(o.id)).map((o) => o.name);
}

/** A cart of menu items. Identical item + options + notes merge into one line. */
export class Cart {
  readonly lines = signal<CartLine[]>([]);
  readonly count = computed(() => this.lines().reduce((s, l) => s + l.quantity, 0));
  readonly subtotal = computed(() =>
    Math.round(this.lines().reduce((s, l) => s + unitPrice(l.item, l.optionIds) * l.quantity, 0) * 100) / 100,
  );
  readonly isEmpty = computed(() => this.lines().length === 0);

  add(item: MenuItem, optionIds: string[] = [], quantity = 1, notes: string | null = null) {
    const key = `${item.id}|${[...optionIds].sort().join(',')}|${notes ?? ''}`;
    this.lines.update((lines) => {
      const existing = lines.find((l) => l.key === key);
      if (existing) return lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, l.quantity + quantity) } : l));
      return [...lines, { key, item, quantity, optionIds, notes }];
    });
  }

  setQuantity(key: string, quantity: number) {
    this.lines.update((lines) =>
      quantity <= 0 ? lines.filter((l) => l.key !== key) : lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, quantity) } : l)),
    );
  }

  quantityOf(itemId: string) {
    return this.lines().filter((l) => l.item.id === itemId).reduce((s, l) => s + l.quantity, 0);
  }

  clear() {
    this.lines.set([]);
  }

  toOrderLines(): OrderLine[] {
    return this.lines().map((l) => ({ menuItemId: l.item.id, quantity: l.quantity, modifierOptionIds: l.optionIds, notes: l.notes }));
  }
}
