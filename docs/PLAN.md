# Restaurant CMS — Plan

## 1. Goal

A restaurant/cafe content and operations system with:

- an **admin portal** where staff manage the menu, tables, orders, reservations, offers and settings
- **table management** where every table shows the order(s) placed at it, live
- **QR table ordering**: each table has a QR code; guests scan it, browse the menu and place an order that is linked to that table
- a **kitchen display** (KDS) that moves orders through New → Preparing → Ready → Served
- a **public site** (landing page, menu, reservation request)
- **background jobs** (Hangfire) for reservation reminders, no-show handling, delayed-order alerts, scheduled offers and daily sales snapshots

## 2. Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | **Angular 22** (latest stable, 22.2.x; Angular now ships one major a year, so v23 is due June 2027) | standalone components, signals, zoneless change detection, new control flow, SSR-ready |
| Frontend tests | **Vitest** (Angular's default runner) + **Playwright** (e2e) | fast unit tests; real-browser flows on desktop + mobile viewports |
| Realtime | **SignalR** (`@microsoft/signalr`) | push new orders / status changes to tables, KDS, dashboard |
| Backend | **.NET 10 (LTS)**, ASP.NET Core Minimal APIs | latest stable .NET (11 is STS and GA on 10 Nov 2026; upgrade = change `TargetFramework`) |
| ORM / DB | **EF Core 10 + Npgsql** on **PostgreSQL 16** | migrations, JSONB, good concurrency (xmin) |
| Jobs | **Hangfire** + `Hangfire.PostgreSql` | recurring + delayed jobs, dashboard at `/hangfire` |
| Auth | JWT bearer, roles **Admin / Manager / Waiter / Kitchen** | admin portal split by role |
| Backend tests | **xUnit** | domain + application services tested with in-memory fakes |
| Dev infra | **docker-compose** (postgres, api, web) | one command local run |

## 3. Architecture

Clean Architecture, dependencies pointing inward:

```
RestaurantCms.Domain          entities, value objects, enums, domain rules (no dependencies)
RestaurantCms.Application     use-case services, DTOs, validation, ports (repository/notifier/scheduler interfaces)
RestaurantCms.Infrastructure  EF Core DbContext + repositories, Hangfire jobs, SignalR notifier, JWT, password hashing, seed data
RestaurantCms.Api             Minimal API endpoints grouped by feature, SignalR hub, auth, OpenAPI, Hangfire dashboard
tests/RestaurantCms.Domain.Tests
tests/RestaurantCms.Application.Tests
```

- **Application has no EF dependency.** It talks to ports (`IMenuRepository`, `IOrderRepository`, `IUnitOfWork`, `IRealtimeNotifier`, `IJobScheduler`, `IClock`). This makes services unit-testable with simple fakes and keeps the DB swappable.
- **Domain enforces the rules**: order status state machine, totals/tax, table status transitions, reservation lifecycle, item availability windows.
- **Result pattern** (`Result<T>`) instead of exceptions for business failures → API maps to `400/404/409` ProblemDetails.
- **Optimistic concurrency** on Orders and Tables (Postgres `xmin`) so two waiters can't overwrite each other.
- **Modular by feature** in API and Angular (menu, tables, orders, reservations, offers, dashboard) — any feature can later be split out into its own service.

### Frontend structure

```
src/app/
  core/        api client, auth (signals store, guard, interceptor), realtime service, mock API, models
  shared/      UI primitives (button, badge, card, dialog, empty state, money pipe)
  layout/      admin shell (sidebar + topbar, mobile bottom nav)
  features/
    public/        landing, menu, reservation request
    order/         QR table ordering (/t/:tableCode)
    admin/
      dashboard/   KPIs, live orders, table occupancy
      menu/        categories, items, modifiers, availability, sold-out toggle
      tables/      floor plan, table detail drawer with orders, open/close sessions, bill
      orders/      board (by status) + list with filters
      kitchen/     KDS view
      reservations/
      offers/
      settings/    restaurant info, tax, currency, QR codes
    auth/login
```

State uses **signals** in small feature stores; HTTP via a typed `ApiClient`. A **mock API mode** (`environment.useMockApi`) serves the same endpoints from an in-memory store so the UI can be demoed and e2e-tested without the backend.

## 4. Domain model

- **RestaurantSettings** — name, tagline, currency, tax rate, service charge, opening hours
- **MenuCategory** — name, description, sort order, active, (optional) availability window e.g. Breakfast 07:00–11:30
- **MenuItem** — name, description, price, image, category, tags (veg, vegan, spicy, GF, chef's pick), prep minutes, is available (sold-out toggle), sort order, calories
- **ModifierGroup / ModifierOption** — e.g. "Size" (required, single), "Add-ons" (optional, multi, max N) with price deltas
- **DiningTable** — code (used in QR URL), label, seats, area (Indoor/Terrace/Bar…), status (Free, Occupied, Reserved, Cleaning), position on the floor grid
- **TableSession** — one guest visit on a table: opened at, closed at, guests, waiter; **orders attach to the session**, so the table always knows its current orders and the bill
- **Order** — number, type (DineIn, Takeaway, QrDineIn), table session, status (Pending → Accepted → Preparing → Ready → Served → Completed / Cancelled), items, notes, totals, timestamps per status
- **OrderItem** — snapshot of item name/price + chosen modifiers, quantity, notes
- **Reservation** — guest name/phone/email, party size, time, table (optional), status (Requested, Confirmed, Seated, Completed, Cancelled, NoShow)
- **Offer** — title, discount %, starts/ends, active (auto-toggled by job)
- **StaffUser** — name, email, password hash, role
- **DailySalesSnapshot** — date, orders, revenue, avg ticket, top items (JSONB)

### Key rules

- Order can be placed on a table only if the table is not `Cleaning`; the first order on a `Free` table opens a session and sets it `Occupied`.
- Sold-out or out-of-window items cannot be ordered; required modifier groups must be satisfied.
- Order totals = Σ(line price + modifiers) × qty → discount → service charge → tax. Money is `decimal`, rounded to 2 dp.
- Status transitions are validated (no `Ready → Pending`); cancellation only before `Served`.
- Closing a session (settling the bill) requires all its orders to be Served/Completed/Cancelled; the table then goes to `Cleaning`, then `Free`.

## 5. API (summary)

```
POST   /api/auth/login
GET    /api/public/menu                       public menu (active, available)
GET    /api/public/tables/{code}              table info for QR page
POST   /api/public/tables/{code}/orders       guest order from QR
POST   /api/public/reservations               reservation request

GET/POST/PUT/DELETE /api/menu/categories[/{id}]
GET/POST/PUT/DELETE /api/menu/items[/{id}]
PATCH  /api/menu/items/{id}/availability
PUT    /api/menu/categories/reorder

GET/POST/PUT/DELETE /api/tables[/{id}]
GET    /api/tables/{id}/current               session + its orders + running bill
POST   /api/tables/{id}/open | close | mark-clean

GET    /api/orders?status=&tableId=&from=&to=
POST   /api/orders                            staff order (dine-in/takeaway)
PATCH  /api/orders/{id}/status

GET/POST/PUT   /api/reservations ; PATCH /api/reservations/{id}/status
GET/POST/PUT/DELETE /api/offers
GET/PUT /api/settings
GET    /api/dashboard/summary

SignalR hub: /hubs/orders  → events: orderCreated, orderUpdated, tableUpdated, orderDelayed
Hangfire dashboard: /hangfire (Admin only)
```

## 6. Hangfire jobs

| Job | Type | What it does |
|---|---|---|
| `ReservationReminderJob` | delayed (scheduled when a reservation is confirmed, 2h before) | sends reminder via `INotificationSender` (logs in dev) |
| `ReservationNoShowJob` | delayed (reservation time + 20 min) | marks NoShow if not seated; frees the held table |
| `DelayedOrderAlertJob` | recurring, every minute | flags orders stuck in Preparing longer than prep time + buffer, pushes `orderDelayed` |
| `OfferSchedulerJob` | recurring, every 5 min | activates/deactivates offers by start/end |
| `DailySalesSnapshotJob` | recurring, 23:55 daily | stores revenue/order KPIs for dashboard trends |
| `StaleSessionCleanupJob` | recurring, hourly | closes empty sessions left open > 6h |

## 7. Design system (from the colour video)

The video's rule: **pick two neutrals that get along, then add ONE accent used only for the thing you want clicked.**

Three palettes from the video are available as a restaurant setting (default: navy + white + hot pink). The cream combination below is one of them:

| Token | Light | Dark |
|---|---|---|
| Background / surface | **Cream `#F3EEE3`** | **Charcoal `#1E1E1C`** |
| Text / strong | **Ink Black `#111111`** | **Sand `#D8CBB3`** |
| Accent (CTA only) | **Burnt Orange `#D9541E`** | Burnt Orange `#D9541E` |

- Accent appears only on primary actions (Place order, Save, Add item), the active nav item and the "needs attention" count — never on decorative elements.
- Table/order statuses use desaturated tints of the neutrals plus small dots, so they inform without competing with the accent.
- Type: **Geist** (UI sans) + **Instrument Serif italic** for display accents ("*made fresh*"), matching the editorial look in the video.
- Responsive: sidebar → bottom nav on phones; table floor grid reflows; QR ordering is mobile-first with a sticky cart.
- Light/dark theme toggle, reduced-motion support, visible focus rings, AA contrast.

## 8. Testing

- **Backend:** xUnit tests for domain rules (totals, state machine, table/session lifecycle, availability windows) and application services (place order on table, close session, reservation lifecycle, job behaviour) using in-memory fakes.
- **Frontend unit (Vitest):** stores, pipes, cart logic, guards.
- **Frontend e2e (Playwright, mock API):** QR ordering → order appears on the table in admin → kitchen moves it to Ready/Served → bill settles; menu item create/sold-out; reservation request. Runs on desktop and mobile viewports.

## 9. Delivery order

1. Plan (this file)
2. Backend: Domain → Application → Infrastructure → Api → tests
3. Frontend: design tokens + shell → menu → tables → orders/KDS → QR ordering → reservations/offers/dashboard → public site
4. Tests + visual pass on mobile/desktop
5. README, docker-compose, migrations instructions
