# JIET Digital Canteen Management System — Progress

Last verified against the codebase on `2026-12-27`.

## Git Status

- **Current branch:** `main` (tracking `origin/main`)
- **Latest commit:** `a503243` — `Harden role-based order access and complete system testing`
- **Remote:** `https://github.com/divyanshu-bindal/Smart-Canteen.git`

## Current Technology Stack

- **Frontend (`frontend/`):** React `^19.3.1`, React DOM `^19.3.1`, TypeScript `~7.0.2`, Vite `^8.4.3`, `oxlint` `^1.97.0`, plain CSS (`src/index.css`, `src/App.css`)
- **Backend (`backend/`):** Node.js (`v24.21.0`), Express `^5.3.0` (CommonJS), `cors` `^2.8.6`, `dotenv` `^18.0.10`, `mysql2` `^3.27.0`, `bcryptjs`, `jsonwebtoken`
- **Database:** MySQL `9.7.1`, database `jiet_canteen` (InnoDB, `utf8mb4`)
- **Live updates:** REST API polling every 3 seconds (Kitchen, Pickup, Student order tracking)

## Database Tables (`backend/src/db/schema.sql`)

1. `users` — all 4 roles (`student`, `kitchen`, `pickup`, `admin`), unique `email` and `roll_number`
2. `categories` — menu categories with `display_order` and `is_active`
3. `menu_items` — prices (`DECIMAL(10,2)`), live available `stock_qty`, and `is_available`
4. `orders` — `order_code`, `status` (`pending_payment`, `paid`, `preparing`, `ready`, `collected`, `expired`, `cancelled`), `total_amount`, `reservation_expires_at`, milestone timestamps
5. `order_items` — purchase-time snapshot of `item_name`, `unit_price`, `quantity`, `line_total`
6. `inventory_reservations` — temporary 5-minute holds (`active`, `consumed`, `released`)
7. `payments` — separate payment records (`provider`: `mock` / `razorpay`, `status`: `initiated` / `success` / `failed`)
8. `refunds` — refund requests and processing status (`requested`, `approved`, `rejected`, `processed`)

Seed data (`backend/src/db/seed.sql`): 5 categories and 14 sample JIET canteen menu items.

## Backend API Routes

- `GET /api/health` — server health check (`backend/src/app.js`)
- `GET /api/health/db` — read-only MySQL connection check (`backend/src/app.js`)
- `GET /api/menu` — list available menu items joined with category names (`backend/src/routes/menuRoutes.js`)
- `POST /api/auth/register` — public **student-only** registration with `bcryptjs` password hashing (`backend/src/routes/authRoutes.js`)
- `POST /api/auth/login` — login by college ID / username or email + password, returns JWT (`backend/src/routes/authRoutes.js`)
- `GET /api/auth/me` — returns currently authenticated user profile (`backend/src/routes/authRoutes.js`)
- `POST /api/auth/staff` — **admin-only** creation of `kitchen`, `pickup`, or `admin` accounts (`backend/src/routes/authRoutes.js`)
- `GET /api/auth/users` — **admin-only** user list without `password_hash` (`backend/src/routes/authRoutes.js`)
- `PATCH /api/auth/users/:id/status` — **admin-only** activate/deactivate accounts (prevents self-deactivation and deactivating last active admin) (`backend/src/routes/authRoutes.js`)
- `GET /api/admin/categories` — **admin-only** list categories for menu management (`backend/src/routes/adminRoutes.js`)
- `GET /api/admin/menu` — **admin-only** list all menu items including disabled items (`backend/src/routes/adminRoutes.js`)
- `POST /api/admin/menu` — **admin-only** create menu item with validation (`backend/src/routes/adminRoutes.js`)
- `PUT /api/admin/menu/:id` — **admin-only** edit menu item details without overwriting reserved stock (`backend/src/routes/adminRoutes.js`)
- `PATCH /api/admin/menu/:id/availability` — **admin-only** enable/disable menu item (`backend/src/routes/adminRoutes.js`)
- `DELETE /api/admin/menu/:id` — **admin-only** safe delete (returns `409` if referenced by orders/reservations) (`backend/src/routes/adminRoutes.js`)
- `GET /api/admin/inventory` — **admin-only** live stock and active reservation totals per item (`backend/src/routes/adminRoutes.js`)
- `PATCH /api/admin/inventory/:id/stock` — **admin-only** transactional stock update (incremental `stock_qty = stock_qty + ?` or explicit set) (`backend/src/routes/adminRoutes.js`)
- `GET /api/admin/orders` — **admin-only** view all orders across all statuses with status counts, status filter, and search (`backend/src/routes/adminRoutes.js`)
- `POST /api/orders` — **student-only**: validate cart, atomically reserve stock in a transaction (`FOR UPDATE`), create order (`pending_payment`), `order_items`, `inventory_reservations`, and initial `mock` payment row using authenticated `req.user.id` (`backend/src/routes/orderRoutes.js`)
- `GET /api/orders` — **kitchen/pickup/admin-only**: list active kitchen/pickup orders (`pending_payment`, `paid`, `preparing`, `ready`) with batched items (`backend/src/routes/orderRoutes.js`)
- `GET /api/orders/my` — **student-only**: list orders for the logged-in student (`backend/src/routes/orderRoutes.js`)
- `GET /api/orders/student/:collegeId` — **student (own only) / admin**: list orders for a specific student college ID (`backend/src/routes/orderRoutes.js`)
- `GET /api/orders/:id` — **role-scoped**: students own orders only; `kitchen` (`paid`, `preparing`, `ready`); `pickup` (`ready`, `collected`); `admin` all orders; `403` otherwise (`backend/src/routes/orderRoutes.js`)
- `PATCH /api/orders/:id/status` — **role-restricted** transactional status updates (`kitchen`/`admin`: `paid → preparing → ready`; `pickup`/`admin`: `ready → collected`) (`backend/src/routes/orderRoutes.js`)
- `POST /api/payments/mock` — **student-only (own order)**: transactional, idempotent simulated payment endpoint (`outcome`: `"success"` or `"failed"`) (`backend/src/routes/paymentRoutes.js`, `backend/src/services/paymentService.js`)

Background service: `backend/src/services/orderExpiryService.js` runs on startup and every 30 seconds to expire unpaid `pending_payment` orders past `reservation_expires_at`, release `active` reservations once, restore `menu_items.stock_qty`, and mark `initiated` payments as `failed`.

## Completed Features

- Project structure (`backend/`, `frontend/`, `docs/`), root `.gitignore`, `README.md`, and `docs/PROJECT_HANDOFF.md`
- MySQL 8-table schema and idempotent sample menu seed data
- Express + `mysql2` connection pool with startup DB check and health endpoints
- Live Menu API (`GET /api/menu`) and grouped Student Menu UI (`App.tsx`) with loading, error, retry, and stock badges
- Student Shopping Cart (`CartSection.tsx`) with quantity controls, stock capping, removal, and integer-paise totals
- Transactional Checkout (`POST /api/orders`) with row locking, 5-minute stock reservation, and `OrderConfirmation.tsx`
- Persistent Student navigation (`Menu | My Orders`), `localStorage` order refs/college ID, student-scoped `MyOrders.tsx`, and 3-second live tracking (`Pending Payment → Preparing → Ready → Collected`)
- Kitchen Dashboard (`KitchenDashboard.tsx`) with 3-second polling and status transitions (`Start Preparing`, `Mark Ready`)
- Pickup Counter Dashboard (`PickupDashboard.tsx`) with `ready` order filtering, token search, 3-second polling, and `Mark Collected`
- Automatic unpaid order expiry & single-release stock restoration (verified end-to-end with before/after stock checks)
- Simulated (mock) payment backend (`POST /api/payments/mock`, `paymentService.js`) with transaction/row locking, reservation expiry verification, failure + retry support, idempotency, and kitchen API restricted to `paid → preparing` (verified end-to-end)
- Frontend simulated payment workflow (`payment.ts`, `paymentApi.ts`, updated `OrderConfirmation.tsx`) with **Pay Now**, **Simulate Success / Failure**, loading/duplicate-click guard, failure retry, expired reservation handling, and `KitchenDashboard.tsx` filtered to display only paid/preparing/ready orders (build verified)
- Authentication & Role-Based Access Control (RBAC): `bcryptjs` password hashing, JWT auth middleware (`authMiddleware.js`), student-only public signup, admin-only staff creation (`POST /api/auth/staff`), CLI script for initial admin (`backend/src/db/createAdmin.js`), backend RBAC + ownership enforcement on orders/payments, `LoginPage.tsx`, `AdminPanel.tsx`, and role-based frontend navigation (7/7 E2E tests passed)
- Complete Admin Dashboard (`backend/src/routes/adminRoutes.js`, `PATCH /api/auth/users/:id/status`, `frontend/src/api/adminApi.ts`, `frontend/src/types/admin.ts`, responsive tabbed `AdminPanel.tsx`):
  - Menu management: create, edit, enable/disable, and safe delete (blocks deletion if referenced by order history/reservations)
  - Inventory management: live stock & active reservation totals, KPI cards, incremental restock (`-1`, `+5`, `+10`), and explicit set-stock control
  - User management: list all accounts, create staff accounts, activate/deactivate accounts (prevents self-deactivation and deactivating the last active admin)
  - Order overview: view all orders across all statuses with status count filters and search by token, student name, or college ID
- Git initialized on `main`, initial commit pushed to GitHub (`origin/main`)

## Pending Features

- Late payment success after expiry auto-refund handling (if real gateway webhooks are ever added)
- Category CRUD & payment/refund views in Admin Dashboard
- Refund request and Admin approval/processing workflow
- Automated test suite & concurrent checkout race test
- Optional future upgrades: Socket.IO for real-time updates; real payment gateway (Razorpay / Digi Campus) only if approved by the college

## Known Limitations

- **Initial admin account:** No default admin password is seeded. Create the first admin locally using `backend/src/db/createAdmin.js` with `ADMIN_NAME`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` env vars.
- **Simulated payments only:** No real payment gateway or merchant credentials are integrated. Backend `POST /api/payments/mock` and frontend demo buttons simulate payment success, failure, and retry. Kitchen rejects `pending_payment → preparing` (`409`) and hides unpaid orders.
- **Hardcoded API URL:** `http://localhost:5000` is hardcoded in `frontend/src/api/menuApi.ts` and `frontend/src/api/orderApi.ts`.
- **Manual restart for `.env` changes:** `node --watch` watches `.js` files only, not `backend/.env`.
- **MySQL public key retrieval:** Controlled by `DB_ALLOW_PUBLIC_KEY_RETRIEVAL` (defaults to `false`). Enable (`true`) in local `backend/.env` only for trusted local development without TLS.
- **Stale cart stock snapshot:** `CartItem.item` caches the `MenuItem` snapshot from when it was added (backend still enforces live stock).
- **Placeholder test script:** `backend/package.json` still has the default failing `test` script.
- **Unused Vite template assets:** `frontend/src/assets/hero.png`, `react.svg`, `vite.svg`, `frontend/public/icons.svg`, and `frontend/README.md`.

## End-to-End Audit Results (`2026-12-27`)

- **Backend syntax checks:** Passed (`node --check` on all `.js` files in `backend/src`).
- **Frontend production build:** Passed (`tsc -b && vite build` in `191ms`, 0 errors).
- **Automated E2E API audit (using temporary `AUD*` records, fully cleaned up):** **45 / 45 passed, 0 failed** covering:
  1. Student registration (ignores supplied `role: 'admin'`), duplicate rejection (`409`), login, `/api/auth/me`, wrong password (`401`).
  2. Public menu browsing (shows enabled, hides disabled) and stock/quantity validation (`409 INSUFFICIENT_STOCK`, `409 ITEM_UNAVAILABLE`, `400`).
  3. Transactional order placement & atomic stock reservation.
  4. Mock payment failure, retry success, no double stock deduction, reservation `consumed`, idempotency, and post-paid failure rejection (`409`).
  5. Unpaid order expiry & single-release stock restoration across repeated expiry runs.
  6. Kitchen workflow: blocks `pending_payment → preparing` (`409`), blocks `paid → ready` (`409`), allows `paid → preparing → ready`, blocks kitchen from `collected` (`403`).
  7. Pickup workflow: blocks `preparing → collected` (`409`), allows `ready → collected`.
  8. Student order history/tracking (`GET /api/orders/my`, `GET /api/orders/:id`) and cross-student isolation (`403`).
  9. Admin menu CRUD (edit preserves stock, safe delete returns `409` on referenced item and `200` on unused item), inventory incremental/set/underflow (`409`), order overview filter/search, self-deactivation block (`409`), and user deactivation.
  10. RBAC cross-role checks (`403` across student/kitchen/pickup/admin boundaries).
  11. Inactive account login (`403`) & existing JWT rejection (`401`), malformed/expired JWT (`401`), and input validation (`400`).
- **Database cleanup:** Verified `0` leftover temporary audit users and `0` leftover temporary menu items.
- **Final backend hardening (`2026-12-27`):**
  - Tightened `GET /api/orders/:id` in `backend/src/routes/orderRoutes.js` to enforce role-scoped order status access (`student`: own only; `kitchen`: `paid`, `preparing`, `ready`; `pickup`: `ready`, `collected`; `admin`: all; `403` otherwise).
  - Confirmed `findOrCreateStudent` had zero code references and removed it from `backend/src/routes/orderRoutes.js`.
  - Focused role-based order access tests: **33 / 33 passed, 0 failed** (using temporary `HRD*` records, cleaned up afterward).
  - Backend syntax checks passed (`node --check` on all `.js` files in `backend/src`) and frontend production build passed (`tsc -b && vite build` in `244ms`).
- **Finalized `README.md` (`2026-12-27`):** Rewritten for GitHub with accurate project structure, prerequisites, MySQL setup, `.env.example` configuration, secure initial admin CLI instructions, user roles/workflows, full API overview, clearly labeled mock-only payment notes, testing results, and current limitations.
- **Minor non-blocking observations:**
  - Interactive browser UI checks (logout button click, cart UI interactions, responsive layout rendering) were not automated in this run.

## Recommended Next Development Task

Expand the **Admin / Operator Dashboard** (protected by existing `admin` RBAC):
1. Add admin APIs and UI for managing categories, menu items, prices, and availability toggles.
2. Add safe incremental restocking (`stock_qty = stock_qty + ?`).
3. Add orders, payments, and refund request/approval views.
