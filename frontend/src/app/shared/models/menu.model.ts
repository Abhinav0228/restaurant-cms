import { Offer } from './offer.model';

export type DietaryTag = 'Vegetarian' | 'Vegan' | 'GlutenFree' | 'Spicy' | 'ChefsPick' | 'New' | 'ContainsNuts';

export const DIETARY_TAGS: { value: DietaryTag; label: string; short: string }[] = [
  { value: 'Vegetarian', label: 'Vegetarian', short: 'V' },
  { value: 'Vegan', label: 'Vegan', short: 'VG' },
  { value: 'GlutenFree', label: 'Gluten free', short: 'GF' },
  { value: 'Spicy', label: 'Spicy', short: 'Hot' },
  { value: 'ContainsNuts', label: 'Contains nuts', short: 'Nuts' },
  { value: 'ChefsPick', label: "Chef's pick", short: "Chef's pick" },
  { value: 'New', label: 'New', short: 'New' },
];

export interface Category {
  id: string;
  name: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  availableFrom: string | null; // "HH:mm:ss"
  availableUntil: string | null;
  itemCount: number;
}

export interface SaveCategory {
  name: string;
  description: string | null;
  isActive: boolean;
  availableFrom: string | null;
  availableUntil: string | null;
}

export interface ModifierOption {
  id: string;
  name: string;
  priceDelta: number;
}

export interface ModifierGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: ModifierOption[];
}

export interface MenuItem {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  tags: DietaryTag[];
  prepMinutes: number;
  calories: number | null;
  sortOrder: number;
  isActive: boolean;
  isAvailable: boolean;
  modifierGroups: ModifierGroup[];
}

export interface SaveMenuItem {
  categoryId: string;
  name: string;
  description: string | null;
  price: number;
  prepMinutes: number;
  tags: DietaryTag[];
  imageUrl: string | null;
  calories: number | null;
  modifierGroups: ModifierGroup[];
  isActive: boolean;
}

export interface PublicCategory {
  id: string;
  name: string;
  description: string | null;
  servingNow: boolean;
  availableFrom: string | null;
  availableUntil: string | null;
  items: MenuItem[];
}

export interface PublicMenu {
  restaurantName: string;
  tagline: string | null;
  currency: string;
  categories: PublicCategory[];
  liveOffers: Offer[];
  address: string | null;
  phone: string | null;
  openingHours: string | null;
  palette: string;
}
