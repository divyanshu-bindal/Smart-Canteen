# JIET Digital Canteen Management System

A centralized, mobile-friendly web application to digitize food ordering at the **JIET, Jodhpur** college canteen—replacing manual counter ordering and paper slips while preventing overselling with live MySQL inventory reservations.

> **For full technical details, architecture, database rules, API contracts, known issues, and next steps, read [docs/PROJECT_HANDOFF.md](docs/PROJECT_HANDOFF.md).**

## Technology Stack

- **Frontend:** React 19, TypeScript 7, Vite 8, plain CSS
- **Backend:** Node.js (v24), Express 5, CORS, dotenv, `mysql2`
- **Database:** MySQL 9.7.1 (`jiet_canteen`, 8 InnoDB tables)
- **Communication:** REST APIs + 3-second polling (Kitchen Dashboard)
- **Payments:** Mock/simulated only (no real payment gateway approved yet)

## Current Status

- **Completed:** Database schema & seed data, Express/MySQL connection pool, `GET /api/menu`, Student Menu UI, Shopping Cart (stock-capped), transactional Checkout (`POST /api/orders` with 5-min stock reservation), Order Confirmation screen, and Kitchen Dashboard (`GET /api/orders`, `PATCH /api/orders/:id/status`).
- **Pending:** Simulated payment confirmation & expiry cleanup, Pickup Dashboard, Student order tracking, Authentication/RBAC, Admin Dashboard, and Refund processing.

## Folder Structure

```text
Smart-Canteen/
├── README.md                  # Project overview & quick start
├── docs/
│   └── PROJECT_HANDOFF.md     # Complete technical handoff documentation
├── backend/                   # Node.js + Express + MySQL API
│   ├── .env.example           # Environment variable template (no real secrets)
│   ├── package.json
│   └── src/
│       ├── app.js             # Express entry point & health routes
│       ├── config/db.js       # MySQL connection pool
│       ├── db/
│       │   ├── schema.sql     # 8-table InnoDB schema
│       │   └── seed.sql       # Sample JIET canteen categories & menu items
│       └── routes/
│           ├── menuRoutes.js  # GET /api/menu
│           └── orderRoutes.js # POST/GET /api/orders, PATCH /api/orders/:id/status
└── frontend/                  # React + TypeScript + Vite web app
    ├── index.html
    ├── package.json
    └── src/
        ├── App.tsx            # Student/Kitchen switcher, menu, cart & checkout
        ├── api/               # menuApi.ts, orderApi.ts
        ├── components/        # CartSection, OrderConfirmation, KitchenDashboard
        └── types/             # menu.ts, cart.ts, order.ts
```

## Setup & Running Locally (Windows PowerShell 5.1)

### 1. Database Setup (MySQL 9.7.1)
Run the schema and sample seed files in PowerShell (do **not** use `<` redirection in PowerShell 5.1):

```powershell
mysql -h 127.0.0.1 -P 3306 -u root -p -e "source E:/Smart-Canteen/backend/src/db/schema.sql"
mysql -h 127.0.0.1 -P 3306 -u root -p -e "source E:/Smart-Canteen/backend/src/db/seed.sql"
```

Create `backend/.env` from `backend/.env.example` and add your local MySQL credentials (`.env` is gitignored—never commit or share your password).

### 2. Start Backend (`http://localhost:5000`)

```powershell
Set-Location E:\Smart-Canteen\backend; npm run dev
```

*(Note: Restart the backend manually whenever you edit `backend/.env`, as `node --watch` only watches `.js` files.)*

### 3. Start Frontend (`http://localhost:5173`)

In a second terminal:

```powershell
npm --prefix E:\Smart-Canteen\frontend run dev
```

To run the frontend TypeScript check and production build:

```powershell
npm --prefix E:\Smart-Canteen\frontend run build
```

## Useful URLs

- **Web App:** `http://localhost:5173/` (Student & Kitchen views)
- **API Health:** `http://localhost:5000/api/health`
- **DB Health:** `http://localhost:5000/api/health/db`
- **Menu API:** `http://localhost:5000/api/menu`
- **Orders API:** `http://localhost:5000/api/orders`
