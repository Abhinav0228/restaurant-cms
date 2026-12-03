# Architecture

Restaurant CMS is built as a **multi-tenant SaaS product**: one deployment serves many restaurants, each with its own staff, menu, tables, orders, guest website and brand colours. The platform operator onboards restaurants and manages their plans from a separate console.

This document explains how the code is organised and the rules that keep it that way as it grows.

## The big picture

```
                 ┌──────────────────────────── Angular app ─────────────────────────────┐
 guests ───────► │ /r/{restaurant}            guest site + QR ordering (no sign-in)     │
 restaurant ───► │ /admin                     staff portal (JWT with the restaurant id) │
 platform ─────► │ /platform                  restaurants, plans, suspensions           │
                 └────────────────────────────────────┬─────────────────────────────────┘
                                                      │ HTTPS /api/v1 + SignalR /hubs/orders
                 ┌────────────────────────────────────▼──────────── .NET API ───────────┐
                 │ Api             endpoint modules, auth policies, tenant resolution   │
                 │ Application     one folder per feature, one class per use case       │
                 │ Domain          entities and business rules, no dependencies         │
                 │ Infrastructure  EF Core + PostgreSQL, Hangfire, SignalR, JWT         │
                 └──────────────────────────────────────────────────────────────────────┘
```

The backend is a **modular monolith** using Clean Architecture with **vertical slices**. That keeps deployment simple (one API, one database) while the code is already split along feature lines. A feature can later move into its own service without rewriting its use cases.

## Backend

### Layers and what they may depend on

| Project | Contains | May reference |
|---|---|---|
| `RestaurantCms.Domain` | Aggregates (`Tenant`, `Order`, `DiningTable`, `MenuItem`, …), value objects, domain events, `Result`/`Error` | nothing |
| `RestaurantCms.Application` | Use cases, DTOs, validators, ports (interfaces), domain-event handlers, job logic | Domain; logging and DI abstractions only |
| `RestaurantCms.Infrastructure` | `AppDbContext`, EF configurations, repositories, Hangfire, SignalR notifier, JWT, seeding | Application, Domain |
| `RestaurantCms.Api` | Endpoint modules, auth policies, tenant resolution, error handling, composition root | everything |

These rules are enforced by tests in `tests/RestaurantCms.Api.Tests/ArchitectureTests.cs`. For example, the build fails if Application references EF Core or ASP.NET Core.

### A use case, end to end

Each use case is one static class holding its request, its validator and its handler:

```csharp
public static class CreateTable
{
    public sealed record Command(TableFields Fields) : ICommand<TableDto>;

    internal sealed class Validator : Validator<Command> { … }

    internal sealed class Handler(ITableRepository tables, ITenantRepository tenants, ITenantContext tenant, IUnitOfWork uow)
        : ICommandHandler<Command, TableDto>
    {
        public async Task<Result<TableDto>> Handle(Command command, CancellationToken ct) { … }
    }
}
```

A request flows like this:

1. **Endpoint module.** `Api/Features/Tables/TableEndpoints.cs` maps `POST /api/v1/tables` and asks for `ICommandHandler<CreateTable.Command, TableDto>`.
2. **Pipeline.** `AddApplication()` registers every handler wrapped in decorators: **logging → validation → handler**. Invalid input becomes a 400 with per-field messages, so the handler never sees it.
3. **Handler.** It loads aggregates through ports, calls domain methods (which return `Result`) and saves through `IUnitOfWork`.
4. **Domain events.** Aggregates raise events such as `OrderPlaced` and `TableStateChanged`. After saving, `AppDbContext` dispatches them. `RealtimeNotifications` pushes them to the restaurant's SignalR group, so screens update without each handler knowing about SignalR.
5. **Response.** `ResultHttp` turns `Result<T>` into `200`/`201`, or a ProblemDetails `400`/`404`/`409`/`403`.

Handlers are `internal`, and endpoints depend only on the handler interfaces. That way the pipeline cannot be bypassed.

### Folder layout

```
Application/Features/
  Menu/            GetCategories, CreateCategory, UpdateCategory, ReorderCategories, CreateMenuItem, GetPublicMenu, …
  Tables/          GetFloor, GetTableDetail, SeatTable, SettleTable, MarkTableClean, CreateTable, …
  Orders/          PlaceStaffOrder, PlaceQrOrder, ChangeOrderStatus, GetOrders (paged), RealtimeNotifications
  Reservations/    GetReservations, CreateReservation, ChangeReservationStatus
  Offers/ Settings/ Dashboard/ Identity/
  Platform/        CreateTenant, GetTenants, UpdateTenantSubscription
  BackgroundJobs/  RestaurantJobs (tenant-agnostic job logic)
Api/Features/      one endpoint module per feature, discovered automatically (IEndpointModule)
Infrastructure/
  Persistence/Configurations/   one EF configuration per aggregate
  Persistence/Repositories/     one repository per port
```

To add a feature, add a folder under `Application/Features` and an `IEndpointModule` under `Api/Features`. Nothing central needs editing: handlers, validators, event handlers and endpoint modules are all discovered at startup.

### Multi-tenancy

Every restaurant is a `Tenant` with a URL slug (`ember-oak`), a plan and a status. All restaurant data derives from `TenantEntity`, which carries `TenantId`.

| Concern | How it works |
|---|---|
| Which restaurant a request is for | `TenantResolutionMiddleware`: from the `tid` claim for staff, or from `/api/v1/public/{tenant}` for guests. Unknown restaurants get 404 and suspended ones get 403, before any handler runs. |
| Reading data | EF Core **global query filters** on `TenantId` for every tenant-owned entity. Handlers never filter by tenant themselves, so they cannot forget to. |
| Writing data | `AppDbContext.SaveChangesAsync` stamps `TenantId` on new rows and throws if a change touches another restaurant's row. |
| Order numbers | Each restaurant counts from 1001, with an atomic upsert into `tenant_counters`. |
| Realtime | SignalR groups `tenant:{id}`; staff only receive their restaurant's events. |
| Background jobs | `TenantJobRunner` runs each recurring job once per active restaurant, with the tenant context set. |
| Plans | `PlanLimits` (Starter 15 tables / 5 staff, Growth 60 / 25, Enterprise unlimited) are checked in `CreateTable` and `CreateStaff`. |
| Emails | Unique across the platform, so sign-in needs only email and password. |

Isolation is covered at three levels:

- **Unit:** domain tests, such as "data cannot be moved to another tenant".
- **Architecture:** a test translates a query for every tenant-owned entity to SQL and checks it filters on `TenantId`.
- **Integration:** with Docker, two restaurants are created through the real API and each checks that it cannot see the other's tables or guest links.

### Cross-cutting concerns

- **Errors:** `Result`/`Error` for expected failures, and `GlobalExceptionHandler` for the rest (logged, answered with ProblemDetails, never a stack trace).
- **Security:** JWT bearer with `tid`, `tslug` and role claims. Policies: `TenantStaff`, `Floor`, `Manager`, `Admin`, `PlatformAdmin`. Guest endpoints are rate-limited.
- **Caching:** the public menu is output-cached and tagged per restaurant. Saving any menu change invalidates that restaurant's tag.
- **Observability:** OpenTelemetry traces and metrics (ASP.NET Core, HttpClient, Npgsql), plus `/health` with a database check.
- **Concurrency:** PostgreSQL `xmin` row versions on aggregates.

## Frontend

Angular 22 with standalone components, signals and zoneless change detection. The structure mirrors the backend's feature slices.

```
src/app/
  core/                 app-wide singletons; no feature imports
    config/             APP_CONFIG token (API URL, mock mode, default restaurant), API_PREFIX
    http/               ApiClient (typed transport) and ApiError (maps ProblemDetails, incl. field errors)
    auth/               AuthStore (session + restaurant), interceptor, guards
    tenant/             TenantStore (guest site restaurant from the URL, staff restaurant from the token)
    realtime/           SignalR connection, filtered to the signed-in restaurant
    theme/ ui/ storage/ palettes, toasts, safe localStorage
    mock/               in-browser API: MockDb + one route file per feature (see below)
  shared/
    models/             API contracts, one file per domain, re-exported from @shared/models
    ui/                 icon, theme toggle, order ticket, item options dialog
    cart/ pipes/ utils/
  layout/admin-shell/   staff portal frame (rail on desktop, tab bar and restaurant bar on phones)
  features/<feature>/
    data-access/        <feature>.api.ts (endpoints) and, where shared state is needed, <feature>.store.ts
    pages/<page>/       routed page: .ts + .html + .scss
    ui/<component>/     presentational pieces used by the pages
    <feature>.routes.ts lazy-loaded routes
```

Imports use path aliases: `@core/*`, `@shared/*`, `@features/*`, `@layout/*` and `@env`. Inside a feature, relative imports are fine.

### Routes

| Path | Who | Notes |
|---|---|---|
| `/r/:tenant`, `/r/:tenant/menu`, `/r/:tenant/reserve` | guests | `tenantRouteGuard` reads the restaurant from the URL |
| `/r/:tenant/t/:code` | guests at a table | the address printed on each QR code |
| `/login` | everyone | sends each role to its home screen |
| `/admin/**` | restaurant staff | `authGuard` + `restaurantStaffGuard` + a role guard per page |
| `/platform` | platform admin | onboarding, plans, suspensions |
| `/t/:code`, `/menu`, `/reserve`, `/` | old links | redirected to the default restaurant, so printed QR codes keep working |

### Mock API

`npm run start:mock` runs the whole app without a backend. The mock follows the same rules as the API, so the e2e tests exercise real behaviour:

- the same route scopes: anonymous, public, staff and platform;
- the same tenant resolution: 404 for unknown restaurants, 403 for suspended ones;
- the same role checks and plan limits;
- the same ProblemDetails shape, including per-field `errors`.

It starts with two restaurants (Ember & Oak on Growth, Blue Door Café on Starter) and a platform admin.

## Testing

| Suite | Where | What it guards |
|---|---|---|
| Domain | `backend/tests/RestaurantCms.Domain.Tests` | business rules, tenancy invariants, domain events |
| Application | `backend/tests/RestaurantCms.Application.Tests` | use cases through the real pipeline (validation, handlers, events) with in-memory ports |
| Architecture + integration | `backend/tests/RestaurantCms.Api.Tests` | layer rules, every handler registered, tenant filters on every table; HTTP tenant isolation against PostgreSQL in Docker (skipped without Docker) |
| Frontend unit | `frontend/src/**/*.spec.ts` (Vitest) | cart, formatting, ApiError, TenantStore, mock API rules including tenancy |
| End-to-end | `frontend/e2e` (Playwright, desktop + phone) | QR order → floor → kitchen → bill, menu editing, roles, bookings, onboarding a restaurant, per-restaurant guest sites |

## Scaling path

The current design runs as one API instance per region, behind a load balancer, with one database. When that stops being enough:

1. **More API instances.** Add a SignalR backplane (Redis or Azure SignalR) and a shared output cache. Set `Hangfire:RunServer=false` on web nodes and run dedicated job workers.
2. **Bigger restaurants.** Move a restaurant to its own database by resolving the connection string per tenant. The global query filters stay as a second line of defence.
3. **Busy features.** A slice such as Orders can become its own service, because its use cases talk to ports, not to other features' tables.
