import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Table } from '@shared/models';

/**
 * Draws a table the way it looks on the floor: 2-tops are round, 4-tops square, bigger tables long,
 * with a chair for every seat. Status is shown by fill and pattern (not colour):
 * free = outline, occupied = solid ink, reserved = dashed, cleaning = hatched.
 */
@Component({
  selector: 'app-table-shape',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './table-shape.html',
  styleUrl: './table-shape.scss',
})
export class TableShape {
  readonly table = input.required<Table>();
  protected readonly patternId = computed(() => `hatch-${this.table().id}`);

  protected readonly fill = computed(() => {
    switch (this.table().status) {
      case 'Occupied': return 'var(--ink)';
      case 'Cleaning': return `url(#${this.patternId()})`;
      default: return 'var(--paper)';
    }
  });
  protected readonly dash = computed(() => (this.table().status === 'Reserved' ? '6 5' : null));

  protected isTaken(i: number) {
    const t = this.table();
    return t.status === 'Occupied' && i < (t.guests ?? t.seats);
  }

  protected readonly geo = computed(() => {
    const seats = this.table().seats;
    const chair = { long: 22, short: 10 };
    const gap = 6;
    const chairs: { x: number; y: number; w: number; h: number }[] = [];

    if (seats <= 2) {
      const tw = 72;
      const w = tw + 2 * (chair.short + gap);
      const h = tw;
      chairs.push({ x: 0, y: (h - chair.long) / 2, w: chair.short, h: chair.long });
      if (seats === 2) chairs.push({ x: w - chair.short, y: (h - chair.long) / 2, w: chair.short, h: chair.long });
      return { round: true, w, h, tw, th: tw, chairs };
    }

    // Rectangular: chairs along top and bottom, ends for odd counts / 4-tops.
    const perSide = seats <= 4 ? 1 : Math.ceil((seats - 2) / 2);
    const tw = seats <= 4 ? 78 : 40 + perSide * 34;
    const th = 70;
    const w = tw + 2 * (chair.short + gap);
    const h = th + 2 * (chair.short + gap);
    const ox = (w - tw) / 2;
    const place = (n: number, y: number) => {
      for (let i = 0; i < n; i++) {
        const x = ox + (tw / n) * (i + 0.5) - chair.long / 2;
        chairs.push({ x, y, w: chair.long, h: chair.short });
      }
    };
    place(perSide, 0);
    place(perSide, h - chair.short);
    const remaining = seats - perSide * 2;
    if (remaining >= 1) chairs.push({ x: 0, y: (h - chair.long) / 2, w: chair.short, h: chair.long });
    if (remaining >= 2) chairs.push({ x: w - chair.short, y: (h - chair.long) / 2, w: chair.short, h: chair.long });
    return { round: false, w, h, tw, th, chairs };
  });
}
