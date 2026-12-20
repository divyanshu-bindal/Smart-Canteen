# JIET Digital Canteen Management System — Project Handoff

> **Purpose:** Complete, source-verified technical handoff so a new AI assistant session or developer can continue building this project immediately without needing prior conversation history.
>
> **Last verified against actual files:** `E:\Smart-Canteen` (Windows, PowerShell 5.1) — 2026-12-20.

---

## 1. Project Background & Objective

- **Project Name:** JIET Digital Canteen Management System
- **Institution:** JIET, Jodhpur
- **Author Context:** Personal college project by a second-year B.Tech CSE (AI/ML) student and beginner developer.
- **Learning Goal:** The project is built incrementally **to learn software development**, not just generate code. Keep explanations simple, avoid overengineering, and avoid unnecessary dependencies.
- **Core Objective:** Digitize the college canteen ordering process and reduce physical crowding at the ordering/payment counter.

---

## 2. Original Canteen Workflow & Problems

1. Students crowd around the physical ordering and payment counter.
2. Orders are taken and tracked manually.
3. Paper slips are handed physically from the ordering counter to the pickup counter.
4. Students may pay before confirming whether food is still in stock.
5. Getting refunds for unavailable items is inconvenient and hard to track.

---

## 3. Proposed Solution & User Roles

One centralized, mobile-friendly web application backed by a single Node.js/Express REST API and a single MySQL database, serving four role-based interfaces:

| Role | DB `users.role` | Intended Capabilities | Current Status |
| :--- | :--- | :--- | :--- |
| **Student** | `student` | Browse menu, view live stock, cart, checkout, pay, track order status | Menu, cart, checkout, and order confirmation **completed**. Payment & live order tracking **pending**. |
| **Kitchen Staff** | `kitchen` | View incoming orders and advance preparation status | Kitchen Dashboard UI + API **completed** (currently accessible via header tab without login). |
| **Pickup Staff** | `pickup` | View `ready` orders and confirm collection (`collected`) | **Pending** (schema supports `ready` / `collected` / `collected_at`). |
| **Admin / Operator** | `admin` | Manage menu, prices, categories, stock, orders, payments, and refunds | **Pending** (schema supports all required tables). |

---

## 4. Technology Stack & Architecture

### Verified Stack & Versions

**Runtime / Tools**
- **OS / Shell:** Windows, PowerShell 5.1 (no `&&` / `||` chaining; no `<` file redirection in PS 5.1)
- **Node.js:** `v24.21.0`
- **npm:** `11.19.0`
- **Database:** MySQL `9.7.1` on `127.0.0.1:3306`, database `jiet_canteen`

**Backend (`backend/package.json`, CommonJS `"type": "commonjs"`)**
- `express`: `5.3.0` (`^5.3.0`)
- `cors`: `2.8.6` (`^2.8.6`)
- `dotenv`: `18.0.10` (`^18.0.10`)
- `mysql2`: `3.27.0` (`^3.27.0`)
- Dev reload uses Node's built-in `node --watch src/app.js` (no `nodemon` installed).

**Frontend (`frontend/package.json`, ESM `"type": "module"`)**
- `react`: `19.3.1` (`^19.3.1`)
- `react-dom`: `19.3.1` (`^19.3.1`)
- `vite`: `8.4.4` (`^8.4.3`)
- `@vitejs/plugin-react`: `6.3.1` (`^6.3.1`)
- `typescript`: `7.0.2` (`~7.0.2`)
- `oxlint`: `1.98.0` (`^1.97.0`)
- `@types/node`: `26.6.12` (`^26.6.12`)
- `@types/react`: `19.3.4` (`^19.3.3`)
- `@types/react-dom`: `19.3.0` (`^19.3.0`)
- Styling: **plain CSS** (`frontend/src/index.css`, `frontend/src/App.css`) — no Tailwind CSS or UI framework installed.

### High-Level Architecture

```text
React + TypeScript Frontend (Vite, http://localhost:5173)
   ├── Student View: Menu → Cart → Checkout → Order Confirmation
   └── Kitchen View: Order Queue (polls GET /api/orders every 3s)
            │
            │ HTTP / JSON (REST API + CORS)
            ▼
Node.js + Express 5 Backend (http://localhost:5000)
   ├── /api/health, /api/health/db
   ├── /api/menu      (backend/src/routes/menuRoutes.js)
   └── /api/orders    (backend/src/routes/orderRoutes.js)
            │
            │ mysql2/promise connection pool (limit: 10)
            ▼
MySQL 9.7.1 Database: jiet_canteen (8 InnoDB tables)
```

### Complete Current Project Tree (excluding `node_modules/` and `dist/`)

```text
E:\Smart-Canteen\
├── README.md
├── docs\
│   └── PROJECT_HANDOFF.md
├── backend\
│   ├── .env                          # Local secrets (gitignored — NOT documented)
│   ├── .env.example                  # Placeholder env template
│   ├── .gitignore
│   ├── package.json
│   ├── package-lock.json
│   └── src\
│       ├── app.js                    # Express entry point, CORS, health routes, router mounts
│       ├── config\
│       │   └── db.js                 # mysql2/promise connection pool + testConnection()
│       ├── db\
│       │   ├── schema.sql            # Creates jiet_canteen DB + 8 InnoDB tables
│       │   └── seed.sql              # Idempotent seed: 5 categories, 14 menu items
│       └── routes\
│           ├── menuRoutes.js         # GET /api/menu
│           └── orderRoutes.js        # POST /api/orders, GET /api/orders, PATCH /api/orders/:id/status
└── frontend\
    ├── .gitignore
    ├── .oxlintrc.json
    ├── README.md                     # Default Vite template README (unchanged)
    ├── index.html                    # Title: "JIET Digital Canteen"
    ├── package.json
    ├── package-lock.json
    ├── tsconfig.json
    ├── tsconfig.app.json
    ├── tsconfig.node.json
    ├── vite.config.ts
    ├── public\
    │   ├── favicon.svg
    │   └── icons.svg                 # Unused Vite template asset
    └── src\
        ├── main.tsx
        ├── index.css                 # Base light theme reset
        ├── App.css                   # All app, cart, confirmation, and kitchen styles
        ├── App.tsx                   # Top-level view switcher, menu, cart, checkout orchestration
        ├── api\
        │   ├── menuApi.ts            # fetchMenuItems()
        │   └── orderApi.ts           # createOrder(), fetchKitchenOrders(), updateOrderStatus()
        ├── components\
        │   ├── CartSection.tsx       # Cart items, qty controls, checkout form, order summary
        │   ├── OrderConfirmation.tsx # Order token, expiry, item snapshot, placeholder payment note
        │   └── KitchenDashboard.tsx  # Live kitchen queue (3s polling) + status action buttons
        ├── types\
        │   ├── menu.ts               # MenuItem, MenuApiResponse
        │   ├── cart.ts               # CartItem
        │   └── order.ts              # OrderStatus, KitchenOrder, CreateOrder*, UpdateOrderStatus*
        └── assets\                   # Unused default Vite assets (hero.png, react.svg, vite.svg)
```

*(Note: There is no `.git` repository inside `E:\Smart-Canteen` yet.)*

---

## 5. Database Schema, Relationships & Critical Logic

Source files: `backend/src/db/schema.sql` and `backend/src/db/seed.sql`.
Engine: **InnoDB**, charset: **utf8mb4**, collation: **utf8mb4_unicode_ci**.
Database name: **`jiet_canteen`**.

### All 8 Tables

1. **`users`**
   - Columns: `id` (PK), `full_name` (`VARCHAR(100)`), `email` (`VARCHAR(150)`, UNIQUE `uq_users_email`), `password_hash` (`VARCHAR(255)`), `roll_number` (`VARCHAR(30)`, NULL, UNIQUE `uq_users_roll_number`), `role` (`ENUM('student','kitchen','pickup','admin')`, default `'student'`), `is_active` (`BOOLEAN`, default `TRUE`), `created_at`, `updated_at`.
   - Note: `roll_number` allows multiple `NULL`s for staff accounts.

2. **`categories`**
   - Columns: `id` (PK), `name` (`VARCHAR(60)`, UNIQUE `uq_categories_name`), `display_order` (`INT UNSIGNED`, default `0`), `is_active` (`BOOLEAN`, default `TRUE`), `created_at`.

3. **`menu_items`**
   - Columns: `id` (PK), `category_id` (FK → `categories.id`), `name` (`VARCHAR(100)`), `description` (`VARCHAR(255)`, NULL), `price` (`DECIMAL(10,2)`, CHECK `price >= 0`), `stock_qty` (`INT UNSIGNED`, default `0`), `is_available` (`BOOLEAN`, default `TRUE`), `image_url` (`VARCHAR(255)`, NULL), `created_at`, `updated_at`.
   - Index: `idx_menu_items_category_available (category_id, is_available)`.
   - **Critical rule:** `stock_qty` strictly represents **currently available stock *after* active reservations and confirmed paid orders have been deducted**. When restocking, always increment (`stock_qty = stock_qty + ?`), never overwrite with a stale read.

4. **`orders`**
   - Columns: `id` (PK), `order_code` (`VARCHAR(30)`, UNIQUE `uq_orders_order_code`), `user_id` (FK → `users.id`), `status` (`ENUM('pending_payment','paid','preparing','ready','collected','expired','cancelled')`, default `'pending_payment'`), `total_amount` (`DECIMAL(10,2)`, CHECK `total_amount >= 0`), `reservation_expires_at` (`DATETIME`, NULL), `notes` (`VARCHAR(255)`, NULL), `paid_at`, `preparing_at`, `ready_at`, `collected_at` (`DATETIME`, NULL), `created_at`, `updated_at`.
   - Indexes: `idx_orders_status_created (status, created_at)`, `idx_orders_user_created (user_id, created_at)`.

5. **`order_items`**
   - Columns: `id` (PK), `order_id` (FK → `orders.id`), `menu_item_id` (FK → `menu_items.id`), `item_name` (`VARCHAR(100)`), `unit_price` (`DECIMAL(10,2)`, CHECK `>= 0`), `quantity` (`INT UNSIGNED`, CHECK `> 0`), `line_total` (`DECIMAL(10,2)`, CHECK `>= 0`).
   - Index: `idx_order_items_order (order_id)`.
   - **Purpose:** Snapshots `item_name`, `unit_price`, and `line_total` at purchase time so later menu edits never alter historical orders.

6. **`inventory_reservations`**
   - Columns: `id` (PK), `order_id` (FK → `orders.id`), `menu_item_id` (FK → `menu_items.id`), `quantity` (`INT UNSIGNED`, CHECK `> 0`), `status` (`ENUM('active','consumed','released')`, default `'active'`), `expires_at` (`DATETIME`), `created_at`, `updated_at`.
   - Unique key: `uq_res_order_item (order_id, menu_item_id)`.
   - Index: `idx_res_status_expires (status, expires_at)`.

7. **`payments`**
   - Columns: `id` (PK), `order_id` (FK → `orders.id`), `provider` (`ENUM('mock','razorpay')`, default `'mock'`), `provider_payment_id` (`VARCHAR(100)`, NULL, UNIQUE `uq_payments_provider_id`), `amount` (`DECIMAL(10,2)`, CHECK `>= 0`), `status` (`ENUM('initiated','success','failed')`, default `'initiated'`), `failure_reason` (`VARCHAR(255)`, NULL), `paid_at` (`DATETIME`, NULL), `created_at`, `updated_at`.
   - Index: `idx_payments_order_status (order_id, status)`.

8. **`refunds`**
   - Columns: `id` (PK), `order_id` (FK → `orders.id`), `payment_id` (FK → `payments.id`), `requested_by` (FK → `users.id`), `processed_by` (FK → `users.id`, NULL), `amount` (`DECIMAL(10,2)`, CHECK `> 0`), `reason` (`VARCHAR(255)`), `status` (`ENUM('requested','approved','rejected','processed')`, default `'requested'`), `provider_refund_id` (`VARCHAR(100)`, NULL, UNIQUE `uq_refunds_provider_id`), `processed_at` (`DATETIME`, NULL), `created_at`, `updated_at`.
   - Index: `idx_refunds_status_created (status, created_at)`.

**Foreign Key Policy:** All foreign keys use `ON DELETE RESTRICT ON UPDATE CASCADE` to protect historical order, payment, and refund records.

### Seed Data (`backend/src/db/seed.sql`)
- Safe to re-run (`INSERT IGNORE` + `WHERE NOT EXISTS`; does not duplicate items or overwrite live `stock_qty`).
- **5 categories:** `Snacks`, `Fast Food`, `Tea & Coffee`, `Cold Beverages`, `Meals & Combos`.
- **14 sample menu items** (INR prices): Samosa (₹15), Bread Pakora (₹20), Veg Puff (₹20), Aloo Paratha (₹40), Masala Maggi (₹35), Veg Grilled Sandwich (₹50), Veg Burger (₹55), Masala Chai (₹15), Hot Coffee (₹25), Cold Coffee (₹50), Nimbu Pani (₹20), Mango Lassi (₹40), Chole Bhature (₹60), Rajma Chawal (₹65).
- **No seeded users** (to avoid hardcoded passwords before auth is implemented).

### Approved Inventory, Expiry & Late-Payment Rules

*(Checkout reservation is implemented; payment confirmation, expiry release, and refunds are **designed/documented but not yet implemented in backend code**.)*

- **Checkout (5-minute hold):** Inside a MySQL transaction, sort items by `menu_item_id ASC` (prevents deadlocks), lock each `menu_items` row with `SELECT ... FOR UPDATE`, check availability & stock, and execute `UPDATE menu_items SET stock_qty = stock_qty - ? WHERE id = ? AND is_available = TRUE AND stock_qty >= ?`. Create `orders` (`pending_payment`), `order_items`, `inventory_reservations` (`active`, `+5 min`), and `payments` (`mock`, `initiated`).
- **Normal payment success before expiry (to implement):** Verify inside a locked transaction that `orders.status = 'pending_payment'` and **all** reservation rows are `'active'` with `expires_at > NOW()`. Then set `payments.status = 'success'`, `inventory_reservations.status = 'consumed'`, `orders.status = 'paid'`.
- **Late payment success after expiry (to implement):** **Never** confirm the order as `paid` if its reservation expired or was released. Record `payments.status = 'success'` (truthfully record captured money), release any still-`'active'` reservations once (returning stock), set `orders.status = 'expired'`, and auto-create a `refunds` row (`status = 'requested'`).
- **Payment failure before expiry (to implement):** Set `payments.status = 'failed'`; keep `orders.status = 'pending_payment'` and reservation `'active'` until `expires_at` so the student can retry.
- **Expiry cleanup (to implement):** Periodically lock expired `'active'` rows, mark them `'released'`, add `quantity` back to `menu_items.stock_qty` **exactly once**, mark order `'expired'`, and mark any `'initiated'` payment `'failed'`.
- **Refund invariant (to implement):** Total non-rejected refunds for a payment must never exceed `payments.amount`.

---

## 6. Backend APIs (`http://localhost:5000`)

Defined in `backend/src/app.js`, `backend/src/routes/menuRoutes.js`, and `backend/src/routes/orderRoutes.js`.
CORS allows only `process.env.FRONTEND_URL` (default `http://localhost:5173`).

| Method & Path | Purpose | Status Codes & Key Behavior |
| :--- | :--- | :--- |
| `GET /api/health` | Server liveness check | `200`: `{ status: "ok", message: "JIET Canteen API is running" }` |
| `GET /api/health/db` | Read-only MySQL check | Runs `SELECT DATABASE() AS db, VERSION() AS version`. `200` on success; `503` generic error on failure (details logged server-side only). |
| `GET /api/menu` | List available menu items | Joins `menu_items` + `categories`, filters `m.is_available = TRUE AND c.is_active = TRUE`, orders by `c.display_order ASC, m.name ASC`. Returns `{ status, count, items[] }` with `id`, `name`, `description`, `price` (decimal string from `mysql2`), `stock_qty`, `category`, `image_url`. `500` on DB error. |
| `POST /api/orders` | Create order & reserve stock | Validates `studentName` (2–100 chars), `collegeId` (3–30 `[A-Za-z0-9-]`), `items[]` (integer `menuItemId > 0`, integer `quantity` 1–100; merges duplicate IDs). Sorts by `menuItemId ASC`, locks & atomically deducts `menu_items.stock_qty` in a transaction, resolves/creates student in `users` by `roll_number`, sets `order_code` to `JIET-<1000+id>`, inserts `orders` (`pending_payment`, +5 min), `order_items` (price/name snapshots), `inventory_reservations` (`active`), and `payments` (`mock`, `initiated`). Uses integer-paise arithmetic. Returns `201`, or `400` / `403` / `404` / `409` / `500` (with rollback). |
| `GET /api/orders` | List active kitchen orders | Returns orders with `status IN ('pending_payment','paid','preparing','ready')`, oldest first (`created_at ASC, id ASC`). Fetches `order_items` in a single batched `WHERE order_id IN (?)` query (no N+1). Returns `{ status, count, orders[] }`. |
| `PATCH /api/orders/:id/status` | Advance kitchen status | Validates `id` and `status` (`"preparing"` or `"ready"`). Locks row with `SELECT ... FOR UPDATE`, enforces `ALLOWED_KITCHEN_TRANSITIONS`: `pending_payment → preparing`, `paid → preparing`, `preparing → ready`. Sets `preparing_at` or `ready_at = NOW()`. Returns `200`, or `400` / `404` / `409` / `500`. |

**Important backend implementation details:**
- `backend/src/config/db.js` exports `{ pool, testConnection }`. Defaults: `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_NAME=jiet_canteen`, `connectionLimit: 10`.
- `require('dotenv').config()` runs at line 3 of `backend/src/app.js`, before importing `./config/db`.
- No authentication middleware exists yet. In `POST /api/orders`, `findOrCreateStudent()` creates placeholder student accounts (`<lowercase_college_id>@student.jiet.local` and `!checkout-no-login-<32-hex-chars>` password hash) and rejects existing non-`student` or inactive users with `403`.
- Backend **must** be manually restarted after editing `backend/.env` because `node --watch` only watches `.js` files.

---

## 7. Frontend Architecture & Functionality

Entry point: `frontend/src/main.tsx` → `frontend/src/App.tsx`.
API base URL: hardcoded as `http://localhost:5000` in both `frontend/src/api/menuApi.ts` and `frontend/src/api/orderApi.ts`.

### Files & Responsibilities

- **`src/types/menu.ts`**: `MenuItem` (`price: string`), `MenuApiResponse`.
- **`src/types/cart.ts`**: `CartItem` (`{ item: MenuItem; quantity: number }`).
- **`src/types/order.ts`**: `OrderStatus`, `KitchenNextStatus`, `OrderItemPayload`, `CreateOrderRequest`, `CreatedOrderItem`, `CreatedOrder`, `CreateOrderApiResponse`, `KitchenOrderItem`, `KitchenOrder`, `OrdersListApiResponse`, `UpdateOrderStatusApiResponse`.
- **`src/api/menuApi.ts`**: `fetchMenuItems(signal?)` — calls `GET /api/menu` with `AbortSignal`.
- **`src/api/orderApi.ts`**: `createOrder(payload)` (`POST /api/orders`), `fetchKitchenOrders(signal?)` (`GET /api/orders`), `updateOrderStatus(orderId, status)` (`PATCH /api/orders/:id/status`).
- **`src/App.tsx`**:
  - Top header with **Student | Kitchen** view switcher and **Cart (N) · ₹XX.XX** toggle (visible in Student view).
  - Fetches live menu on mount and whenever `reloadKey` increments (after checkout success, checkout error, or **Try Again**).
  - Groups items by category using `Map` to preserve backend `display_order`.
  - Shows stock badges: `stock_qty <= 0` → `Out of stock`, `<= 10` → `Only X left`, else `X in stock`.
  - Manages in-memory cart state with integer-paise math and caps quantity at `item.stock_qty`.
  - Clears cart **only** after `POST /api/orders` succeeds, then shows `OrderConfirmation`.
- **`src/components/CartSection.tsx`**:
  - Item list with `−` / `+` (capped at `stock_qty`), **Remove**, and **Clear Cart**.
  - Order Summary panel with **Student Name** + **College ID / Roll No.** checkout form, client-side validation, submitting state (`Reserving Order...`), and inline error display.
- **`src/components/OrderConfirmation.tsx`**:
  - Displays `Pending Payment` pill, reservation expiry time, `orderCode` (`JIET-1001`), student name/ID, reserved items snapshot, total amount, and placeholder payment notice.
- **`src/components/KitchenDashboard.tsx`**:
  - Polls `GET /api/orders` every **3 seconds** (`POLL_INTERVAL_MS = 3000`) with overlap guard (`inFlightRef`), mount guard (`mountedRef`), and interval cleanup on unmount.
  - Shows live counts (`Pending`, `Preparing`, `Ready`), last-updated timestamp, and manual **Refresh** button.
  - Renders order cards with token, order time, status badge, item quantities, and transition buttons (`Start Preparing` → `Mark Ready` → `Ready for pickup counter` label).
  - Keeps existing orders visible if a background poll fails (shows inline error banner).

---

## 8. Implementation Status

### Completed
- Workspace structure (`backend/`, `frontend/`, `docs/`).
- React + TypeScript + Vite frontend setup (`frontend/`).
- Node.js + Express 5 + CORS + dotenv + `mysql2` backend setup (`backend/`).
- Full 8-table MySQL schema (`backend/src/db/schema.sql`) and idempotent seed data (`backend/src/db/seed.sql`) — **applied by user to MySQL 9.7.1**.
- Backend DB connection pool, startup check, `GET /api/health`, and `GET /api/health/db`.
- Live menu API (`GET /api/menu`) and grouped Student Menu UI with loading, error, retry, and empty states.
- Student shopping cart with stock capping, integer-paise totals, and Order Summary.
- Transactional checkout (`POST /api/orders`) with row locking, atomic stock deduction, reservation creation, initial `mock` payment row, and `OrderConfirmation` screen.
- Kitchen Dashboard (`GET /api/orders`, `PATCH /api/orders/:id/status`, `KitchenDashboard.tsx`) with 3-second polling and enforced status transitions.

### Partially Completed
- **`users` / student identity:** Table exists and checkout creates/reuses student rows by `roll_number`, but real signup/login/JWT auth and role enforcement are **not** built yet.
- **`inventory_reservations`:** Rows are created as `'active'` with a 5-minute `expires_at` during checkout, **but** no expiry cleanup job, release logic, or consumption logic exists yet.
- **`payments`:** Initial `('mock', 'initiated')` rows are inserted at checkout, **but** no payment simulation endpoints or UI exist yet.
- **Kitchen transition rule:** Currently allows `pending_payment → preparing` temporarily because payments aren't built yet. Must be tightened to `paid → preparing` once payment confirmation is implemented.

### Pending
- Simulated (mock) payment flow (success, failure, retry, timeout, late-payment-after-expiry auto-refund).
- Automatic expired-reservation cleanup timer (releasing stock back exactly once).
- Authentication & role-based access control (`bcrypt`, JWT, staff accounts, protected routes).
- Student order tracking screen (lookup/history + live polling).
- Pickup Counter Dashboard (`ready → collected`, setting `collected_at`).
- Admin / Operator Dashboard (CRUD categories & menu items, safe incremental restocking, orders/payments view, unavailable-item cancellation).
- Refund request & Admin approval/processing APIs and UI.
- Real payment gateway (Razorpay / Digi Campus) — **blocked pending college approval**.
- Optional future upgrade: replace polling with Socket.IO.

---

## 9. Completed Tests & Actual Results

All tests below were actually executed during development:

| Test | Command / Target | Actual Result |
| :--- | :--- | :--- |
| Node / npm versions | `node -v`, `npm -v` | `v24.21.0`, `11.19.0` |
| Backend DB connection | `npm run dev` (after `.env` configured and stale PID `22048` restarted) | `◇ injected env (7) from .env`, `Server running on http://localhost:5000`, `MySQL connected to database "jiet_canteen"` |
| `GET /api/menu` | `Invoke-RestMethod http://localhost:5000/api/menu` | HTTP `200`, `status: "ok"`, `count: 14`, all 14 seeded items with joined category names |
| `POST /api/orders` (invalid) | Empty `items: []` | HTTP `400` |
| `POST /api/orders` (oversell) | `menuItemId: 1`, `quantity: 99` (50 in stock) | HTTP `409` (rolled back cleanly) |
| Real order creation (by user) | Observed via `GET /api/orders` | Order `JIET-1001` (`id: 1`, `pending_payment`, `totalAmount: "110.00"`, 3 items: Veg Puff ×1, Aloo Paratha ×1, Veg Grilled Sandwich ×1) exists in MySQL |
| `GET /api/orders` | `Invoke-RestMethod http://localhost:5000/api/orders` | HTTP `200`, `count: 1`, returned `JIET-1001` with its 3 items |
| `PATCH /api/orders/1/status` (invalid) | `{"status":"collected"}` | HTTP `400` |
| Backend syntax checks | `node --check src/routes/orderRoutes.js` & `src/app.js` | Both exited with code `0` |
| Frontend TypeScript + build | `npm --prefix E:\Smart-Canteen\frontend run build` | Passed with `0` errors (`tsc -b && vite build`, `✓ built in 186ms`) |

**Not yet tested:**
- End-to-end concurrent/simultaneous checkout race test (e.g., 3 requests racing for the last 2 items).
- `PATCH /api/orders/:id/status` valid transitions (`pending_payment → preparing → ready`) and invalid `409` transitions against live DB data (avoided mutating user's `JIET-1001` order).
- `frontend` `npm run lint` (`oxlint`).
- `backend` `npm start` (only `npm run dev` was run).
- Mobile/browser UI visual verification across screen sizes.
- `GET /api/health/db` after the stale-process restart was confirmed by startup `testConnection()` log, not re-probed directly via HTTP afterward.

---

## 10. Known Issues & Technical Debt

1. **Hardcoded API URL:** `http://localhost:5000` is hardcoded in `frontend/src/api/menuApi.ts` and `frontend/src/api/orderApi.ts` — move to `import.meta.env.VITE_API_BASE_URL` later.
2. **No `.env` watch reload:** Editing `backend/.env` does not trigger `node --watch` restart; always restart the backend process manually after changing `.env`. *(Note: an earlier stale server logged `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` purely because it started before `.env` had `DB_*` variables; once restarted with all 7 env vars, MySQL 9.7.1 connected cleanly.)*
3. **Cart stock snapshot staleness:** `CartItem.item` caches the `MenuItem` from when it was added. When `reloadKey` refreshes `items` from `GET /api/menu` (e.g., after an insufficient-stock error), the cart still displays the old `stock_qty` until the item is removed/re-added (the backend still blocks overselling).
4. **No reservation expiry cleanup:** Abandoned `pending_payment` orders currently hold `stock_qty` indefinitely until expiry cleanup is built.
5. **No authentication / authorization:** Kitchen Dashboard is open to anyone clicking the tab, and `POST /api/orders` accepts `collegeId` directly without login.
6. **Student name mismatch on repeat `collegeId`:** `findOrCreateStudent()` reuses the existing `users.id` without overwriting `users.full_name`, while recording the checkout-entered name in `orders.notes` and response JSON.
7. **Unused Vite template files:** `frontend/src/assets/hero.png`, `react.svg`, `vite.svg`, `frontend/public/icons.svg`, and `frontend/README.md` are leftovers from Vite scaffolding.
8. **Placeholder `test` script:** `backend/package.json` still has `"test": "echo \"Error: no test specified\" && exit 1"`.
9. **No Git repo yet:** `E:\Smart-Canteen` has no `.git` directory yet.

---

## 11. Exact Instructions to Start Database, Backend & Frontend

### 1. Database (MySQL 9.7.1)
Ensure the existing local MySQL `9.7.1` service is running on `127.0.0.1:3306`.
To initialize on a fresh machine (in PowerShell 5.1 — do **not** use `<`):
```powershell
mysql -h 127.0.0.1 -P 3306 -u root -p -e "source E:/Smart-Canteen/backend/src/db/schema.sql"
mysql -h 127.0.0.1 -P 3306 -u root -p -e "source E:/Smart-Canteen/backend/src/db/seed.sql"
```
Configure `E:\Smart-Canteen\backend\.env` locally (copy from `backend/.env.example` and fill in your own password; **never commit `.env`**):
```env
PORT=5000
FRONTEND_URL=http://localhost:5173
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=<your_local_mysql_password>
DB_NAME=jiet_canteen
```

### 2. Backend (`http://localhost:5000`)
```powershell
Set-Location E:\Smart-Canteen\backend; npm run dev
```
Expected output:
```text
◇ injected env (7) from .env
Server running on http://localhost:5000
MySQL connected to database "jiet_canteen"
```
Quick checks:
- [http://localhost:5000/api/health](http://localhost:5000/api/health)
- [http://localhost:5000/api/health/db](http://localhost:5000/api/health/db)
- [http://localhost:5000/api/menu](http://localhost:5000/api/menu)
- [http://localhost:5000/api/orders](http://localhost:5000/api/orders)

### 3. Frontend (`http://localhost:5173`)
In a separate terminal:
```powershell
npm --prefix E:\Smart-Canteen\frontend run dev
```
Build check:
```powershell
npm --prefix E:\Smart-Canteen\frontend run build
```

*(Note for AI agents on Windows: start dev servers with `BypassSandbox: true` and `IsDaemon: true` so the user's browser can reach `localhost:5173` and `localhost:5000`. Avoid sharing or reading `backend/.env` contents.)*

---

## 12. Recommended Next Development Steps (In Order)

1. **Simulated (Mock) Payment Flow & Reservation Lifecycle**
   - Add mock payment endpoints (success / fail / retry) using a separate payment service module (`backend/src/services/paymentService.js`) so a real gateway can replace it later.
   - Implement the locked reservation verification rule (valid → `consumed` + `paid`; expired/released → keep `payment = success`, keep `order = expired`, auto-create `refunds` row).
   - Add the periodic expired-reservation cleanup timer (release `'active'` holds where `expires_at < NOW()`, restore `stock_qty` once, set order `'expired'`, mark `'initiated'` payments `'failed'`).
   - Tighten Kitchen transitions so only `'paid'` orders can move to `'preparing'`.
2. **Pickup Counter Dashboard**
   - Fetch `ready` orders and allow marking `ready → collected` (setting `collected_at = NOW()`).
3. **Student Order Tracking**
   - Add endpoint to look up orders by `order_code` or student account and poll status updates (`Pending Payment → Paid → Preparing → Ready → Collected`).
4. **Authentication & Role-Based Access Control**
   - Install `bcrypt` and `jsonwebtoken`, build register/login APIs, add auth/role middleware, switch `POST /api/orders` to use the authenticated user's ID, and protect Kitchen / Pickup / Admin routes.
5. **Admin / Operator Dashboard**
   - Manage categories, menu items, prices, availability toggles, and safe incremental restocking (`stock_qty = stock_qty + ?`).
   - View orders, payments, and cancel unavailable items (auto-creating refund requests).
6. **Refund Workflow**
   - Build refund request/approve/reject/process endpoints and UI enforcing `SUM(non-rejected refunds) <= payments.amount`.
7. **Testing, Cleanup & College Submission Polish**
   - Move API URL to `VITE_API_BASE_URL`, sync cart stock on menu refresh, test concurrent checkout overselling, run `oxlint`, remove unused Vite template assets, and initialize Git.
8. **Optional Future Upgrades (Only After Approval)**
   - Replace 3s polling with Socket.IO.
   - Integrate Razorpay or Digi Campus merchant API **only if approved by the college**.

---

## 13. Important Decisions & Constraints

- **No payment approval yet:** Do **not** assume Razorpay credentials, merchant API access, or Digi Campus integration permission. Build all payment workflows behind a mock provider (`payments.provider = 'mock'`).
- **Keep it simple (no overengineering):** No microservices, Docker, Redis, GraphQL, message queues, or ORMs. Plain SQL with `mysql2/promise` and REST APIs with polling first.
- **Single centralized backend & database:** All four interfaces (Student, Kitchen, Pickup, Admin) share the same Express server and `jiet_canteen` MySQL database.
- **Beginner-friendly workflow:** Work incrementally, explain decisions in plain language, avoid unnecessary packages, and ask before installing packages, changing the schema, or modifying MySQL settings.
- **Security hygiene:** Never commit or paste `backend/.env` credentials/passwords. Keep error responses generic (no stack traces or SQL leaks).
- **Money precision:** Always store money as `DECIMAL(10,2)` in MySQL and calculate totals in integer paise in JavaScript.
