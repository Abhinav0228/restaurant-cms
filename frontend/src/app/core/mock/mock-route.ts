import { HttpRequest } from '@angular/common/http';
import { MockDb } from './mock-db';

/**
 * Who may call a route, mirroring the API's route groups:
 * anonymous (sign-in), public (guest site, scoped by /public/{tenant}), staff (restaurant token) and platform (operator token).
 */
export type MockScope = 'anonymous' | 'public' | 'staff' | 'platform';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Body = any;

export interface MockRoute {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Path after /api/v1 (for public routes: after /public/{tenant}). */
  path: RegExp;
  scope: MockScope;
  /** Roles allowed, for staff routes. Omit for any restaurant staff. */
  roles?: string[];
  handle: (match: RegExpMatchArray, req: HttpRequest<Body>, db: MockDb) => unknown;
}

const ID = '([\\w-]+)';

/** Small helper so route tables read like the API's endpoint modules. */
export const route = (
  method: MockRoute['method'], path: string, scope: MockScope, handle: MockRoute['handle'], roles?: string[],
): MockRoute => ({ method, path: new RegExp(`^${path.replaceAll('{id}', ID).replaceAll('{code}', '([^/]+)').replaceAll('{key}', '([^/]+)')}$`), scope, handle, roles });

export const MANAGERS = ['Admin', 'Manager'];
export const FLOOR = ['Admin', 'Manager', 'Waiter'];
