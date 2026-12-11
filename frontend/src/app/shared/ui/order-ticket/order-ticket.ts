import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Order, OrderStatus } from '@shared/models';
import { ElapsedPipe, MoneyPipe } from '@shared/pipes';
import { Icon } from '@shared/ui/icon/icon';
import { ticketTimer } from '@shared/utils/ticket-timer';

export const STATUS_LABEL: Record<OrderStatus, string> = {
  Pending: 'New',
  Accepted: 'Accepted',
  Preparing: 'Cooking',
  Ready: 'Ready to serve',
  Served: 'Served',
  Completed: 'Paid',
  Cancelled: 'Cancelled',
};

/** The next step a member of staff would take for an order, and its button label. */
export function nextStep(o: Order): { status: OrderStatus; label: string } | null {
  switch (o.status) {
    case 'Pending': return { status: 'Accepted', label: 'Accept' };
    case 'Accepted': return { status: 'Preparing', label: 'Start cooking' };
    case 'Preparing': return { status: 'Ready', label: 'Mark ready' };
    case 'Ready': return { status: 'Served', label: 'Mark served' };
    default: return null;
  }
}

/**
 * A kitchen-ticket style card for one order. The accent only appears when the order needs someone
 * to act: a new guest order, food ready to carry, or a delay.
 */
@Component({
  selector: 'app-order-ticket',
  imports: [MoneyPipe, ElapsedPipe, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './order-ticket.html',
  styleUrl: './order-ticket.scss',
})
export class OrderTicket {
  readonly order = input.required<Order>();
  readonly currency = input('INR');
  readonly now = input(Date.now());
  readonly actions = input(true);
  readonly showPrices = input(true);
  readonly showTable = input(true);
  readonly advance = output<OrderStatus>();
  readonly cancelOrder = output<void>();

  protected readonly step = computed(() => nextStep(this.order()));
  protected readonly isActive = computed(() => ['Pending', 'Accepted', 'Preparing', 'Ready'].includes(this.order().status));
  protected readonly needsAction = computed(() => {
    const o = this.order();
    return o.status === 'Pending' || o.status === 'Ready' || (o.isDelayed && this.isActive());
  });
  protected readonly label = computed(() => STATUS_LABEL[this.order().status]);
  /** Live clock against the prep time, or against time on the pass once the food is ready. */
  protected readonly timer = computed(() => ticketTimer(this.order(), this.now()));
  protected readonly where = computed(() => {
    const o = this.order();
    if (!this.showTable()) return o.type === 'QrDineIn' ? 'Ordered from table' : 'Taken by staff';
    if (o.type === 'Takeaway') return o.customerName ? `Takeaway for ${o.customerName}` : 'Takeaway';
    return `${o.tableLabel ?? 'Table'}${o.type === 'QrDineIn' ? ', from QR code' : ''}`;
  });

  protected modNames(mods: { name: string }[]) {
    return mods.map((m) => m.name).join(', ');
  }
}
