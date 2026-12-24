# JIET Digital Canteen Management System — Progress

Last verified against the codebase on `2026-12-20`.

## Git Status

- **Current branch:** `main` (tracking `origin/main`)
- **Latest commit:** `2a28129` — `Initial commit: JIET Digital Canteen MVP`
- **Remote:** `https://github.com/divyanshu-bindal/Smart-Canteen.git`

## Current Technology Stack

- **Frontend (`frontend/`):** React `^19.3.1`, React DOM `^19.3.1`, TypeScript `~7.0.2`, Vite `^8.4.3`, `oxlint` `^1.97.0`, plain CSS (`src/index.css`, `src/App.css`)
- **Backend (`backend/`):** Node.js (`v24.21.0`), Express `^5.3.0` (CommonJS), `cors` `^2.8.6`, `dotenv` `^18.0.10`, `mysql2` `^3.27.0`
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
- `POST /api/orders` — validate cart, atomically reserve stock in a transaction (`FOR UPDATE`), create order (`pending_payment`), `order_items`, `inventory_reservations`, and initial `mock` payment row (`backend/src/routes/orderRoutes.js`)
- `GET /api/orders` — list active kitchen/pickup orders (`pending_payment`, `paid`, `preparing`, `ready`) with batched items (`backend/src/routes/orderRoutes.js`)
- `GET /api/orders/student/:collegeId` — list orders for a specific student college ID (`backend/src/routes/orderRoutes.js`)
- `GET /api/orders/:id` — fetch one order (any status, including `collected` and `expired`) with items and timestamps (`backend/src/routes/orderRoutes.js`)
- `PATCH /api/orders/:id/status` — transactional status updates (`paid` → `preparing` → `ready` → `collected`; unpaid `pending_payment` orders rejected with `409`) (`backend/src/routes/orderRoutes.js`)
- `POST /api/payments/mock` — transactional, idempotent simulated payment endpoint (`outcome`: `"success"` or `"failed"`). Verifies `pending_payment` status and active unexpired reservations with `FOR UPDATE` row locks (`backend/src/routes/paymentRoutes.js`, `backend/src/services/paymentService.js`)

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
- Git initialized on `main`, initial commit pushed to GitHub (`origin/main`)

## Pending Features

- Late payment success after expiry auto-refund handling (if real gateway webhooks are ever added)
- Authentication & role-based access control (`bcrypt`, JWT, staff accounts, protected routes)
- Admin / Operator Dashboard (categories, menu CRUD, safe incremental restocking, orders/payments view)
- Refund request and Admin approval/processing workflow
- Automated test suite & concurrent checkout race test
- Optional future upgrades: Socket.IO for real-time updates; real payment gateway (Razorpay / Digi Campus) only if approved by the college

## Known Limitations

- **No authentication / RBAC:** Kitchen and Pickup views are open via header tabs; `POST /api/orders` and `GET /api/orders/student/:collegeId` rely on the submitted college ID without login.
- **Simulated payments only:** No real payment gateway or merchant credentials are integrated. Backend `POST /api/payments/mock` and frontend demo buttons simulate payment success, failure, and retry. Kitchen rejects `pending_payment → preparing` (`409`) and hides unpaid orders.
- **Hardcoded API URL:** `http://localhost:5000` is hardcoded in `frontend/src/api/menuApi.ts` and `frontend/src/api/orderApi.ts`.
- **Manual restart for `.env` changes:** `node --watch` watches `.js` files only, not `backend/.env`.
- **MySQL public key retrieval:** Controlled by `DB_ALLOW_PUBLIC_KEY_RETRIEVAL` (defaults to `false`). Enable (`true`) in local `backend/.env` only for trusted local development without TLS.
- **Stale cart stock snapshot:** `CartItem.item` caches the `MenuItem` snapshot from when it was added (backend still enforces live stock).
- **Placeholder test script:** `backend/package.json` still has the default failing `test` script.
- **Unused Vite template assets:** `frontend/src/assets/hero.png`, `react.svg`, `vite.svg`, `frontend/public/icons.svg`, and `frontend/README.md`.

## Recommended Next Development Task

Implement **Authentication & Role-Based Access Control (RBAC)**:
1. Add `bcrypt` and `jsonwebtoken` (with `JWT_SECRET` in `backend/.env`).
2. Build register/login APIs using the existing `users` table (`student`, `kitchen`, `pickup`, `admin`).
3. Protect Kitchen, Pickup, and Admin endpoints and views by role, and switch `POST /api/orders` to read `user_id` from the authenticated student's token.
