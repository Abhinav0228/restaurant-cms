import { MenuItem } from '@shared/models';
import {
  EMPTY_QUERY,
  countLabel,
  filterCategories,
  isEmptyQuery,
  matchesQuery,
  normalize,
  queryFromParams,
  queryToParams,
  toggleDiet,
} from '@shared/utils/menu-filter';

const item = (over: Partial<MenuItem> = {}): MenuItem => ({
  id: 'x', categoryId: 'c', name: 'Item', description: null, price: 100, imageUrl: null, tags: [],
  prepMinutes: 10, calories: null, sortOrder: 0, isActive: true, isAvailable: true, modifierGroups: [],
  ...over,
});

const salad = item({ id: 'salad', name: 'Garden salad', description: 'Leaves, walnuts and lemon', tags: ['Vegan', 'GlutenFree', 'ContainsNuts'] });
const curry = item({ id: 'curry', name: 'Paneer curry', description: 'Slow cooked, very hot', tags: ['Vegetarian', 'Spicy'] });
const brulee = item({ id: 'brulee', name: 'Crème brûlée', tags: ['Vegetarian', 'GlutenFree'] });
const burger = item({
  id: 'burger', name: 'Smash burger', tags: [],
  modifierGroups: [{ id: 'g', name: 'Extras', minSelect: 0, maxSelect: 2, options: [{ id: 'bacon', name: 'Smoked bacon', priceDelta: 90 }] }],
});

const params = (values: Record<string, string>) => ({ get: (k: string) => values[k] ?? null });

describe('menu filter', () => {
  it('normalizes case and accents', () => {
    expect(normalize('  Crème Brûlée ')).toBe('creme brulee');
  });

  it('matches every word of the search in the name, description or option names', () => {
    expect(matchesQuery(salad, { text: 'garden', diets: [] })).toBe(true);
    expect(matchesQuery(salad, { text: 'lemon salad', diets: [] })).toBe(true);
    expect(matchesQuery(salad, { text: 'lemon curry', diets: [] })).toBe(false);
    expect(matchesQuery(brulee, { text: 'creme', diets: [] })).toBe(true);
    expect(matchesQuery(burger, { text: 'bacon', diets: [] })).toBe(true);
  });

  it('requires every chosen diet', () => {
    expect(matchesQuery(salad, { text: '', diets: ['Vegan', 'GlutenFree'] })).toBe(true);
    expect(matchesQuery(brulee, { text: '', diets: ['Vegan', 'GlutenFree'] })).toBe(false);
  });

  it('treats vegan dishes as vegetarian', () => {
    expect(matchesQuery(salad, { text: '', diets: ['Vegetarian'] })).toBe(true);
    expect(matchesQuery(burger, { text: '', diets: ['Vegetarian'] })).toBe(false);
  });

  it('treats nut free as dishes without the nuts tag', () => {
    expect(matchesQuery(salad, { text: '', diets: ['NutFree'] })).toBe(false);
    expect(matchesQuery(curry, { text: '', diets: ['NutFree'] })).toBe(true);
  });

  it('drops categories left empty and keeps the order of the rest', () => {
    const cats = [
      { id: 'starters', items: [salad, burger] },
      { id: 'mains', items: [curry] },
      { id: 'desserts', items: [brulee] },
    ];
    const result = filterCategories(cats, { text: '', diets: ['GlutenFree'] });
    expect(result.map((c) => c.id)).toEqual(['starters', 'desserts']);
    expect(result[0].items.map((i) => i.id)).toEqual(['salad']);
    expect(filterCategories(cats, EMPTY_QUERY)).toBe(cats);
  });

  it('reads and writes URL params', () => {
    expect(queryFromParams(params({ q: 'curry', diet: 'Vegan,Bogus,Vegan,NutFree' }))).toEqual({ text: 'curry', diets: ['Vegan', 'NutFree'] });
    expect(queryFromParams(params({}))).toEqual(EMPTY_QUERY);
    expect(queryToParams({ text: '  ', diets: [] })).toEqual({ q: null, diet: null });
    expect(queryToParams({ text: 'tea', diets: ['Vegan', 'GlutenFree'] })).toEqual({ q: 'tea', diet: 'Vegan,GlutenFree' });
  });

  it('toggles diets and keeps them in chip order', () => {
    let q = toggleDiet(EMPTY_QUERY, 'NutFree');
    q = toggleDiet(q, 'Vegan');
    expect(q.diets).toEqual(['Vegan', 'NutFree']);
    expect(toggleDiet(q, 'Vegan').diets).toEqual(['NutFree']);
    expect(isEmptyQuery(toggleDiet(toggleDiet(q, 'Vegan'), 'NutFree'))).toBe(true);
  });

  it('counts dishes', () => {
    expect(countLabel([{ items: [1] }])).toBe('1 dish');
    expect(countLabel([{ items: [1, 2] }, { items: [3] }])).toBe('3 dishes');
  });
});
