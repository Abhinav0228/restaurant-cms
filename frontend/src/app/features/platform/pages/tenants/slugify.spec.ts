import { slugify } from './tenants.page';

describe('slugify', () => {
  it('turns a restaurant name into a web address', () => {
    expect(slugify('Blue Door Café')).toBe('blue-door-cafe');
    expect(slugify('Ember & Oak')).toBe('ember-and-oak');
    expect(slugify('  --Spice   Route!! ')).toBe('spice-route');
  });
});
