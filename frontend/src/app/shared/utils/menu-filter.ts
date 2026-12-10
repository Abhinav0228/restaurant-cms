import { DietaryTag, MenuItem } from '@shared/models';

/** The diet choices a guest can filter by. "NutFree" is the absence of the ContainsNuts tag. */
export type DietFilter = 'Vegetarian' | 'Vegan' | 'GlutenFree' | 'Spicy' | 'NutFree';

export const DIET_FILTERS: { value: DietFilter; label: string }[] = [
  { value: 'Vegetarian', label: 'Vegetarian' },
  { value: 'Vegan', label: 'Vegan' },
  { value: 'GlutenFree', label: 'Gluten free' },
  { value: 'NutFree', label: 'Nut free' },
  { value: 'Spicy', label: 'Spicy' },
];

export interface MenuQuery {
  /** Free text matched against item names, descriptions and option names. */
  text: string;
  /** Every chosen diet must match (vegan AND gluten free, not OR). */
  diets: DietFilter[];
}

export const EMPTY_QUERY: MenuQuery = { text: '', diets: [] };

export function isEmptyQuery(q: MenuQuery) {
  return !q.text.trim() && !q.diets.length;
}

/** Lower-cases and strips accents, so "cafe" finds "Café" and "creme" finds "Crème brûlée". */
export function normalize(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

function matchesDiet(tags: DietaryTag[], diet: DietFilter) {
  switch (diet) {
    case 'NutFree':
      return !tags.includes('ContainsNuts');
    case 'Vegetarian':
      // Vegan food is vegetarian too, even if only tagged vegan.
      return tags.includes('Vegetarian') || tags.includes('Vegan');
    default:
      return tags.includes(diet);
  }
}

/** True when the item matches every word of the search and every chosen diet. */
export function matchesQuery(item: MenuItem, q: MenuQuery) {
  if (!q.diets.every((d) => matchesDiet(item.tags, d))) return false;
  const words = normalize(q.text).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = normalize(
    [item.name, item.description ?? '', ...item.modifierGroups.flatMap((g) => g.options.map((o) => o.name))].join(' '),
  );
  return words.every((w) => haystack.includes(w));
}

/**
 * Narrows each category to the items that match, and drops categories left empty.
 * Categories and items keep their order; an empty query returns the input unchanged.
 */
export function filterCategories<C extends { items: MenuItem[] }>(categories: C[], q: MenuQuery): C[] {
  if (isEmptyQuery(q)) return categories;
  return categories
    .map((c) => ({ ...c, items: c.items.filter((i) => matchesQuery(i, q)) }))
    .filter((c) => c.items.length > 0);
}

/** Reads `?q=…&diet=Vegan,GlutenFree` from the URL. Unknown diets are ignored. */
export function queryFromParams(params: { get(name: string): string | null }): MenuQuery {
  const known = new Set(DIET_FILTERS.map((d) => d.value as string));
  const diets = (params.get('diet') ?? '')
    .split(',')
    .map((d) => d.trim())
    .filter((d): d is DietFilter => known.has(d));
  return { text: params.get('q') ?? '', diets: [...new Set(diets)] };
}

/** The query params for a menu query, with empty values left out so a clean URL stays clean. */
export function queryToParams(q: MenuQuery): { q: string | null; diet: string | null } {
  return { q: q.text.trim() || null, diet: q.diets.length ? q.diets.join(',') : null };
}

/** Adds the diet when it isn't chosen and removes it when it is. */
export function toggleDiet(q: MenuQuery, diet: DietFilter): MenuQuery {
  const diets = q.diets.includes(diet) ? q.diets.filter((d) => d !== diet) : [...q.diets, diet];
  // Keep the order of the chips, so the URL doesn't depend on click order.
  return { ...q, diets: DIET_FILTERS.map((d) => d.value).filter((d) => diets.includes(d)) };
}

/** "3 dishes" / "1 dish" across all categories. */
export function countLabel(categories: { items: unknown[] }[]) {
  const n = categories.reduce((sum, c) => sum + c.items.length, 0);
  return `${n} ${n === 1 ? 'dish' : 'dishes'}`;
}
