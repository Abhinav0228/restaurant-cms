import { HttpErrorResponse, HttpInterceptorFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, delay, of, throwError } from 'rxjs';
import { API_PREFIX, APP_CONFIG } from '@core/config/app-config';
import { MockDb, MockProblem } from './mock-db';
import { MockRoute } from './mock-route';
import { adminRoutes } from './routes/admin.mock';
import { identityRoutes } from './routes/identity.mock';
import { menuRoutes } from './routes/menu.mock';
import { orderRoutes } from './routes/orders.mock';
import { platformRoutes } from './routes/platform.mock';
import { publicRoutes } from './routes/public.mock';
import { reservationRoutes } from './routes/reservations.mock';
import { tableRoutes } from './routes/tables.mock';

const ROUTES: MockRoute[] = [
  ...identityRoutes, ...menuRoutes, ...tableRoutes, ...orderRoutes, ...reservationRoutes, ...adminRoutes, ...platformRoutes,
];
const LATENCY = 120;
/** Requests that create something answer 201, like the API's Created results. */
const CREATES = /^\/(menu\/categories|menu\/items|tables|orders|reservations|offers|staff|platform\/tenants)$/;
const GUEST_CREATES = /^\/(tables\/[^/]+\/orders|reservations)$/;

/**
 * Serves /api/v1/* from the in-browser MockDb when the app runs with useMockApi.
 * Applies the same pipeline as the API: resolve the restaurant, check the caller, then run the handler.
 */
export const mockApiInterceptor: HttpInterceptorFn = (req, next) => {
  const config = inject(APP_CONFIG);
  if (!config.useMockApi) return next(req);
  const prefix = config.apiUrl + API_PREFIX;
  if (!req.url.startsWith(prefix)) return next(req);

  const db = inject(MockDb);
  let path = req.url.slice(prefix.length).split('?')[0];

  try {
    let candidates = ROUTES;
    const guest = path.match(/^\/public\/([^/]+)(\/.*)$/);
    if (guest) {
      db.useSlug(decodeURIComponent(guest[1])); // tenant resolution, like TenantResolutionMiddleware
      path = guest[2];
      candidates = publicRoutes;
    }

    for (const r of candidates) {
      if (r.method !== req.method) continue;
      const match = path.match(r.path);
      if (!match) continue;
      authorize(r, req, db);
      const body = r.handle(match, req, db) ?? null;
      const created = req.method === 'POST' && (guest ? GUEST_CREATES : CREATES).test(path);
      const status = created ? 201 : body === null ? 204 : 200;
      return of(new HttpResponse({ status, body: structuredClone(body), url: req.url })).pipe(delay(LATENCY));
    }
    throw new MockProblem(404, `No mock route for ${req.method} ${path}`);
  } catch (e) {
    if (e instanceof MockProblem) return fail(req, e);
    return fail(req, new MockProblem(500, e instanceof Error ? e.message : 'Mock error'));
  }
};

/** Same rules as the API's authorization policies. Staff calls also select the caller's restaurant. */
function authorize(route: MockRoute, req: HttpRequest<unknown>, db: MockDb) {
  if (route.scope === 'anonymous' || route.scope === 'public') return;
  const user = db.userForToken(req.headers.get('Authorization'));
  if (!user) throw new MockProblem(401, 'Sign in to continue.', 'Auth.Unauthorized');
  if (route.scope === 'platform') {
    if (user.role !== 'PlatformAdmin') throw new MockProblem(403, "Your role doesn't allow this action.", 'Auth.Forbidden');
    return;
  }
  if (!user.tenantId) throw new MockProblem(403, 'Sign in with a restaurant account.', 'Auth.Forbidden');
  if (route.roles && !route.roles.includes(user.role)) throw new MockProblem(403, "Your role doesn't allow this action.", 'Auth.Forbidden');
  db.use(user.tenantId);
}

function fail(req: HttpRequest<unknown>, problem: MockProblem): Observable<never> {
  const error = { title: problem.message, status: problem.status, code: problem.code, errors: problem.fields };
  return throwError(() => new HttpErrorResponse({ status: problem.status, error, url: req.url })).pipe(
    // delay() does not apply to errors, so wrap in a timer-based observable
    (source) => new Observable<never>((sub) => {
      const t = setTimeout(() => source.subscribe(sub), LATENCY);
      return () => clearTimeout(t);
    }),
  );
}
