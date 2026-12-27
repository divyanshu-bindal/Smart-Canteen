# JIET Digital Canteen Management System

A full-stack, mobile-friendly web application to digitize food ordering at the **JIET, Jodhpur** college canteen—replacing manual counter ordering and paper slips while preventing overselling through transactional MySQL inventory reservations, simulated (**mock**) payments, and role-based workflows.

> **Important:** All payments in this project are **MOCK / simulated only** for demonstration and academic testing. There is **no** real Razorpay integration, **no** actual refund processing, and **no** Digii-Campus integration.

For milestone history and verification details, see [PROGRESS.md](PROGRESS.md). For earlier design notes, see [docs/PROJECT_HANDOFF.md](docs/PROJECT_HANDOFF.md).

---

## Implemented Features

- **Public Menu Browsing:** Live MySQL-backed menu grouped by category with stock status badges (`in stock`, `low stock`, `out of stock`).
- **Authentication & Role-Based Access Control (RBAC):**
  - `bcryptjs` password hashing and JWT-based authentication (`Authorization: Bearer <token>`).
  - Public registration is strictly **student-only** (any supplied role is ignored).
  - Staff accounts (`kitchen`, `pickup`, `admin`) can only be created by an authenticated **admin**.
  - Inactive accounts are blocked from both login (`403`) and existing-token API access (`401`).
- **Shopping Cart & Transactional Checkout:**
  - Client-side cart with quantity controls, stock capping, removal, and integer-paise total calculation.
  - `POST /api/orders` locks menu rows (`FOR UPDATE`), deducts available stock atomically, creates a `pending_payment` order, creates a 5-minute `inventory_reservations` hold, and records an initial `mock` payment row.
- **Simulated (Mock) Payments:**
  - `POST /api/payments/mock` supports `success` and `failed` outcomes, retry while the reservation is still active, reservation-expiry enforcement, and idempotent repeated success requests.
  - Stock is consumed without double-deduction on payment success.
- **Automatic Unpaid Order Expiry:**
  - Background job (`orderExpiryService.js`) runs on server startup and every 30 seconds to expire overdue `pending_payment` orders, release `active` reservations **exactly once**, restore `menu_items.stock_qty` incrementally, and mark `initiated` payments as `failed`.
- **Kitchen Dashboard:**
  - 3-second polling for active orders (displays paid, preparing, and ready orders).
  - Enforces valid transitions (`paid → preparing → ready`); blocks unpaid orders (`409`).
- **Pickup Counter Dashboard:**
  - 3-second polling filtered to `ready` orders with token search and `Mark Collected` (`ready → collected`).
- **Student Order Tracking & History:**
  - `My Orders` view with live 3-second polling across `Pending Payment → Preparing → Ready → Collected`.
  - Students can only view and pay for their own orders.
- **Admin Dashboard (4 Responsive Tabs):**
  - **Menu Management:** Create, edit (without overwriting reserved stock), enable/disable, and safely delete menu items (deletion is blocked with `409` if referenced by past orders or reservations).
  - **Inventory:** KPI cards (Total Items, Low Stock, Out of Stock, Active Reservations), incremental restock (`−1`, `+5`, `+10`), and explicit `Set` stock controls using row-locked transactions.
  - **Users & Staff:** View all accounts (no password hashes exposed), create `kitchen`/`pickup`/`admin` staff accounts, and activate/deactivate accounts (prevents self-deactivation and deactivating the last active admin).
  - **Orders Overview:** View all orders across all statuses with status count filter chips and search by token, student name, or college ID.

---

## Tech Stack & Architecture

- **Frontend (`frontend/`):** React 19, TypeScript 7, Vite 8, plain CSS (`src/App.css`, `src/index.css`)
- **Backend (`backend/`):** Node.js (v24), Express 5 (CommonJS), `cors`, `dotenv`, `mysql2`, `bcryptjs`, `jsonwebtoken`
- **Database:** MySQL 8.0+ / 9.x (`jiet_canteen`, 8 InnoDB tables, `utf8mb4`)
- **Communication:** REST APIs with JWT bearer tokens + 3-second polling for Kitchen, Pickup, and Student order tracking
- **Payments:** **Mock/simulated only** (`provider: 'mock'`)

### Project Structure

```text
Smart-Canteen/
├── README.md
├── PROGRESS.md
├── docs/
│   └── PROJECT_HANDOFF.md
├── backend/
│   ├── .env.example                 # Environment variable template (no real secrets)
│   ├── package.json
│   └── src/
│       ├── app.js                   # Express server entry point & health endpoints
│       ├── config/db.js             # MySQL connection pool
│       ├── db/
│       │   ├── schema.sql           # 8-table InnoDB database schema
│       │   ├── seed.sql             # Sample categories & menu items
│       │   ├── createAdmin.js       # Secure CLI script to create initial admin
│       │   └── resetAdminPassword.js# Secure CLI script to reset admin password
│       ├── middleware/
│       │   └── authMiddleware.js    # JWT authentication & role authorization
│       ├── routes/
│       │   ├── authRoutes.js        # Register, login, /me, staff & user management
│       │   ├── menuRoutes.js        # Public GET /api/menu
│       │   ├── orderRoutes.js       # Checkout, dashboards, tracking, status updates
│       │   ├── paymentRoutes.js     # Simulated POST /api/payments/mock
│       │   └── adminRoutes.js       # Admin menu, inventory & orders management APIs
│       └── services/
│           ├── orderExpiryService.js# 30s background unpaid-order expiry job
│           └── paymentService.js    # Transactional, idempotent mock payment logic
└── frontend/
    ├── index.html
    ├── package.json
    └── src/
        ├── App.tsx                  # Auth session, role-based navigation & student menu
        ├── App.css                  # Responsive application styles
        ├── index.css                # Base CSS styles
        ├── main.tsx                 # React entry point
        ├── api/                     # authApi, menuApi, orderApi, paymentApi, adminApi
        ├── components/              # LoginPage, CartSection, OrderConfirmation,
        │                            # MyOrders, KitchenDashboard, PickupDashboard, AdminPanel
        └── types/                   # auth, menu, cart, order, payment, admin
```

### Database Schema (`backend/src/db/schema.sql`)

8 InnoDB tables:
1. `users` — all 4 roles (`student`, `kitchen`, `pickup`, `admin`), `is_active`, unique `email` and `roll_number`
2. `categories` — menu categories with `display_order` and `is_active`
3. `menu_items` — prices (`DECIMAL(10,2)`), live available `stock_qty`, and `is_available`
4. `orders` — `order_code`, lifecycle `status` (`pending_payment`, `paid`, `preparing`, `ready`, `collected`, `expired`, `cancelled`), `total_amount`, `reservation_expires_at`, milestone timestamps
5. `order_items` — purchase-time snapshot of item name, unit price, quantity, and line total
6. `inventory_reservations` — temporary 5-minute stock holds (`active`, `consumed`, `released`)
7. `payments` — payment attempts (`provider`: `mock` / `razorpay` enum in schema; only `mock` is implemented)
8. `refunds` — schema table reserved for future use (**no refund APIs or workflows are implemented**)

---

## Prerequisites

- **Node.js** (v24 recommended; v18+ works) and **npm**
- **MySQL** 8.0.16+ (or 9.x) running locally on port `3306`
- Windows PowerShell 5.1 (or equivalent terminal)

---

## Setup & Installation

### 1. Database Setup

Create the `jiet_canteen` database and load the schema and sample menu seed data (in Windows PowerShell 5.1, use `source` instead of `<` redirection):

```powershell
mysql -h 127.0.0.1 -P 3306 -u root -p -e "source E:/Smart-Canteen/backend/src/db/schema.sql"
mysql -h 127.0.0.1 -P 3306 -u root -p -e "source E:/Smart-Canteen/backend/src/db/seed.sql"
```

Seed data adds 5 categories and 14 sample JIET canteen menu items.

### 2. Backend Installation & Environment Configuration

```powershell
Set-Location E:\Smart-Canteen\backend
npm install
Copy-Item .env.example .env
```

Edit `backend/.env` with your local values (`.env` is gitignored—never commit secrets or passwords). Reference [backend/.env.example](backend/.env.example):

```env
PORT=5000
FRONTEND_URL=http://localhost:5173

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=jiet_canteen
# Enable only for trusted local development without TLS
DB_ALLOW_PUBLIC_KEY_RETRIEVAL=false

# JWT Authentication (replace with a strong random secret in local .env)
JWT_SECRET=replace_with_a_strong_random_secret
JWT_EXPIRES_IN=8h
```

> `JWT_SECRET` must be at least 16 characters long. Restart the backend manually whenever you edit `backend/.env` (`node --watch` watches `.js` files only).

### 3. Create the Initial Admin Account Securely

No default admin account or password is seeded. Create your first admin locally using environment variables in PowerShell:

```powershell
Set-Location E:\Smart-Canteen\backend
$env:ADMIN_USERNAME="ADMIN01"
$env:ADMIN_NAME="Canteen Admin"
$env:ADMIN_EMAIL="admin@jiet.local"
$env:ADMIN_PASSWORD="ReplaceWithStrongPassword"
node src/db/createAdmin.js
Remove-Item Env:ADMIN_PASSWORD
```

If you ever need to reset an existing admin's password locally:

```powershell
Set-Location E:\Smart-Canteen\backend
$env:ADMIN_USERNAME="ADMIN01"
$env:ADMIN_PASSWORD="ReplaceWithNewStrongPassword"
node src/db/resetAdminPassword.js
Remove-Item Env:ADMIN_PASSWORD
```

### 4. Frontend Installation

```powershell
Set-Location E:\Smart-Canteen\frontend
npm install
```

---

## Running the Application

### Start Backend (`http://localhost:5000`)

```powershell
Set-Location E:\Smart-Canteen\backend
npm run dev
```

### Start Frontend (`http://localhost:5173`)

In a second terminal:

```powershell
npm --prefix E:\Smart-Canteen\frontend run dev
```

### Production Build & Syntax Checks

```powershell
# Frontend TypeScript check + Vite production build
npm --prefix E:\Smart-Canteen\frontend run build

# Backend JavaScript syntax check (PowerShell)
Get-ChildItem -Recurse -Filter '*.js' E:\Smart-Canteen\backend\src | ForEach-Object { node --check $_.FullName }
```

---

## User Roles & Workflows

| Role | Access | Workflow |
| --- | --- | --- |
| **Student** | Public registration & login | Browse menu → Add to cart → Checkout (5-min stock hold) → **Mock** Pay Now (success/failure/retry) → Track order in `My Orders` |
| **Kitchen** | Created by Admin | View paid/preparing/ready orders → `Start Preparing` (`paid → preparing`) → `Mark Ready` (`preparing → ready`) |
| **Pickup** | Created by Admin | View `ready` orders → Search token → `Mark Collected` (`ready → collected`) |
| **Admin** | CLI script / Admin panel | Full access to Admin Dashboard (Menu, Inventory, Users & Staff, Orders Overview) plus Kitchen and Pickup views |

---

## API Overview

### Health & Public
- `GET /api/health` — API server status
- `GET /api/health/db` — MySQL connectivity check
- `GET /api/menu` — Public list of available menu items in active categories

### Authentication & Users (`/api/auth`)
- `POST /api/auth/register` — Public **student-only** signup
- `POST /api/auth/login` — Login by college ID/username or email + password (returns JWT)
- `GET /api/auth/me` — Authenticated user profile
- `POST /api/auth/staff` — **Admin only:** create `kitchen`, `pickup`, or `admin` account
- `GET /api/auth/users` — **Admin only:** list all accounts (without `password_hash`)
- `PATCH /api/auth/users/:id/status` — **Admin only:** activate/deactivate accounts (blocks self-deactivation and deactivating the last active admin)

### Orders (`/api/orders`)
- `POST /api/orders` — **Student only:** transactional checkout with 5-minute stock reservation
- `GET /api/orders` — **Kitchen / Pickup / Admin:** list active kitchen/pickup orders
- `GET /api/orders/my` — **Student only:** logged-in student's order history
- `GET /api/orders/student/:collegeId` — **Student (own ID only) / Admin**
- `GET /api/orders/:id` — **Role-scoped:** `student` (own only), `kitchen` (`paid`, `preparing`, `ready`), `pickup` (`ready`, `collected`), `admin` (all); `403` otherwise
- `PATCH /api/orders/:id/status` — **Kitchen/Admin:** `paid → preparing → ready`; **Pickup/Admin:** `ready → collected`

### Payments (`/api/payments`) — Mock Only
- `POST /api/payments/mock` — **Student only (own order):** simulated payment (`outcome`: `"success"` or `"failed"`) with transaction locking, expiry validation, retry support, and idempotency

### Admin Management (`/api/admin`) — Admin Only
- `GET /api/admin/categories` — List all categories
- `GET /api/admin/menu` — List all menu items (including disabled)
- `POST /api/admin/menu` — Create menu item
- `PUT /api/admin/menu/:id` — Edit menu item details (does not overwrite reserved stock)
- `PATCH /api/admin/menu/:id/availability` — Enable/disable menu item
- `DELETE /api/admin/menu/:id` — Safe delete (`409` if referenced by orders/reservations)
- `GET /api/admin/inventory` — Live stock and active reservation totals
- `PATCH /api/admin/inventory/:id/stock` — Transactional stock update (`increment` or `set`)
- `GET /api/admin/orders` — All orders across all statuses (`?status=` and `?search=`)

---

## Testing Results

Last verified on `2026-12-27`:

- **Backend syntax checks:** Passed (`node --check` on all `.js` files under `backend/src`).
- **Frontend production build:** Passed (`tsc -b && vite build`, 0 errors).
- **Automated E2E API audit** (temporary `AUD*` records, cleaned up afterward): **45 / 45 passed, 0 failed** covering registration/login, menu & stock validation, checkout & atomic reservation, mock payment failure/retry/idempotency, unpaid order expiry & single-release restoration, kitchen & pickup transitions, student tracking isolation, admin CRUD/inventory/user/order management, RBAC cross-role checks, inactive accounts, and invalid/expired JWTs.
- **Role-scoped `GET /api/orders/:id` access matrix** (temporary `HRD*` records, cleaned up afterward): **33 / 33 passed, 0 failed** across `student`, `kitchen`, `pickup`, and `admin` roles.
- **Database cleanup check:** Confirmed `0` leftover temporary audit records.

---

## Current Limitations

- **Mock payments only:** No real payment gateway (Razorpay, etc.) or merchant credentials are integrated.
- **No refund workflows:** The `refunds` table exists in `schema.sql` for future planning, but no refund APIs or UI are implemented.
- **No Digii-Campus integration:** Student login uses local accounts stored in MySQL.
- **Hardcoded frontend API base URL:** `http://localhost:5000` is currently set in `frontend/src/api/*.ts`.
- **Manual restart for `.env` changes:** `node --watch` only watches `.js` files.
- **No category CRUD UI:** Categories are currently managed via SQL seed/schema; the Admin Dashboard supports menu items inside existing categories.
- **Placeholder `npm test` script:** `backend/package.json` still has the default failing `test` script.
- **Unused Vite template assets:** `frontend/src/assets/hero.png`, `react.svg`, `vite.svg`, and `frontend/README.md` are still present.
- **Browser UI checks:** Interactive browser click-through testing (logout button, cart UI, responsive layouts) was verified via production build rather than automated browser tests.
