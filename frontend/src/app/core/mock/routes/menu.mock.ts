import { MANAGERS, route } from '../mock-route';

export const menuRoutes = [
  route('GET', '/menu/categories', 'staff', (_m, _r, db) => db.categories()),
  route('POST', '/menu/categories', 'staff', (_m, r, db) => db.saveCategory(r.body), MANAGERS),
  route('PUT', '/menu/categories/order', 'staff', (_m, r, db) => db.reorderCategories(r.body.orderedIds), MANAGERS),
  route('PUT', '/menu/categories/{id}', 'staff', (m, r, db) => db.saveCategory(r.body, m[1]), MANAGERS),
  route('DELETE', '/menu/categories/{id}', 'staff', (m, _r, db) => db.deleteCategory(m[1]), MANAGERS),
  route('GET', '/menu/items', 'staff', (_m, r, db) => db.items(r.params.get('categoryId'), r.params.get('search'))),
  route('POST', '/menu/items', 'staff', (_m, r, db) => db.saveItem(r.body), MANAGERS),
  route('PUT', '/menu/items/{id}', 'staff', (m, r, db) => db.saveItem(r.body, m[1]), MANAGERS),
  route('DELETE', '/menu/items/{id}', 'staff', (m, _r, db) => db.deleteItem(m[1]), MANAGERS),
  route('PATCH', '/menu/items/{id}/availability', 'staff', (m, r, db) => db.setAvailability(m[1], r.body.isAvailable)),
];
