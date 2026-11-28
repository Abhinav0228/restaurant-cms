import { TestBed } from '@angular/core/testing';
import { Order } from '@shared/models';
import { OrderTicket, nextStep } from '@shared/ui/order-ticket/order-ticket';

const order = (over: Partial<Order> = {}): Order => ({
  id: 'o1', number: 1001, type: 'QrDineIn', status: 'Pending', tableId: 't2', tableLabel: 'Table 2', tableSessionId: 's1',
  customerName: null, notes: null,
  items: [{ id: 'i1', menuItemId: 'm', name: 'Margherita', unitPrice: 520, quantity: 2, notes: 'well done',
    modifiers: [{ name: 'Burrata', priceDelta: 180 }], lineTotal: 1400 }],
  subtotal: 1400, discountPercent: 0, discountAmount: 0, serviceChargeAmount: 0, taxAmount: 70, total: 1470,
  expectedPrepMinutes: 15, isDelayed: false, placedAt: new Date().toISOString(), acceptedAt: null, preparingAt: null,
  readyAt: null, servedAt: null, completedAt: null, cancelledAt: null, cancelReason: null,
  ...over,
});

describe('nextStep', () => {
  it('follows the kitchen workflow and stops once served', () => {
    expect(nextStep(order({ status: 'Pending' }))?.status).toBe('Accepted');
    expect(nextStep(order({ status: 'Accepted' }))?.status).toBe('Preparing');
    expect(nextStep(order({ status: 'Preparing' }))?.status).toBe('Ready');
    expect(nextStep(order({ status: 'Ready' }))?.status).toBe('Served');
    expect(nextStep(order({ status: 'Served' }))).toBeNull();
    expect(nextStep(order({ status: 'Cancelled' }))).toBeNull();
  });
});

describe('OrderTicket', () => {
  function render(o: Order) {
    const fixture = TestBed.createComponent(OrderTicket);
    fixture.componentRef.setInput('order', o);
    fixture.detectChanges();
    return fixture;
  }

  it('shows lines, options, notes and the table', () => {
    const el: HTMLElement = render(order()).nativeElement;
    expect(el.textContent).toContain('#1001');
    expect(el.textContent).toContain('Table 2, from QR code');
    expect(el.textContent).toContain('Burrata');
    expect(el.textContent).toContain('well done');
  });

  it('marks orders that need someone to act', () => {
    const pending: HTMLElement = render(order({ status: 'Pending' })).nativeElement;
    expect(pending.querySelector('.ticket')!.classList).toContain('attn');
    const cooking: HTMLElement = render(order({ status: 'Preparing' })).nativeElement;
    expect(cooking.querySelector('.ticket')!.classList).not.toContain('attn');
  });

  it('emits the next status when the main button is pressed', () => {
    const fixture = render(order({ status: 'Preparing' }));
    let emitted: string | null = null;
    fixture.componentInstance.advance.subscribe((s) => (emitted = s));
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.actions .btn')!;
    expect(button.textContent?.trim()).toBe('Mark ready');
    button.click();
    expect(emitted).toBe('Ready');
  });

  it('hides actions for finished orders', () => {
    const el: HTMLElement = render(order({ status: 'Completed' })).nativeElement;
    expect(el.querySelector('.actions')).toBeNull();
  });
});
