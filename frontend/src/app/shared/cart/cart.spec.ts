import { MenuItem } from '@shared/models';
import { Cart, optionNames, unitPrice } from '@shared/cart/cart';

const item = (over: Partial<MenuItem> = {}): MenuItem => ({
  id: 'pizza', categoryId: 'mains', name: 'Margherita', description: null, price: 500, imageUrl: null, tags: [],
  prepMinutes: 15, calories: null, sortOrder: 0, isActive: true, isAvailable: true,
  modifierGroups: [{ id: 'g', name: 'Extras', minSelect: 0, maxSelect: 3, options: [
    { id: 'burrata', name: 'Burrata', priceDelta: 180 },
    { id: 'oil', name: 'Chilli oil', priceDelta: 30 },
  ] }],
  ...over,
});

describe('Cart', () => {
  it('merges identical lines and keeps different options apart', () => {
    const cart = new Cart();
    cart.add(item());
    cart.add(item());
    cart.add(item(), ['burrata']);
    expect(cart.lines().length).toBe(2);
    expect(cart.count()).toBe(3);
    expect(cart.quantityOf('pizza')).toBe(3);
  });

  it('prices lines including options', () => {
    const cart = new Cart();
    cart.add(item(), ['burrata', 'oil'], 2);
    expect(unitPrice(item(), ['burrata', 'oil'])).toBe(710);
    expect(cart.subtotal()).toBe(1420);
    expect(optionNames(item(), ['oil'])).toEqual(['Chilli oil']);
  });

  it('removes a line when its quantity drops to zero and caps at 50', () => {
    const cart = new Cart();
    cart.add(item());
    const key = cart.lines()[0].key;
    cart.setQuantity(key, 99);
    expect(cart.count()).toBe(50);
    cart.setQuantity(key, 0);
    expect(cart.isEmpty()).toBe(true);
  });

  it('maps to API order lines', () => {
    const cart = new Cart();
    cart.add(item(), ['oil'], 1, 'no basil');
    expect(cart.toOrderLines()).toEqual([{ menuItemId: 'pizza', quantity: 1, modifierOptionIds: ['oil'], notes: 'no basil' }]);
  });
});
