-- ============================================================================
-- JIET Digital Canteen Management System
-- MySQL Database Schema (MVP)
--
-- Requirements: MySQL 8.0.16+ (for enforced CHECK constraints)
-- Engine: InnoDB (supports foreign keys, row-level locking, and transactions)
-- Charset: utf8mb4 (full Unicode support)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS jiet_canteen
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE jiet_canteen;

-- ----------------------------------------------------------------------------
-- 1. users
-- Stores all 4 roles (student, kitchen, pickup, admin) in one table.
-- Note: Multiple NULL values are allowed in roll_number (for staff accounts).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED    NOT NULL AUTO_INCREMENT,
  full_name     VARCHAR(100)    NOT NULL,
  email         VARCHAR(150)    NOT NULL,
  password_hash VARCHAR(255)    NOT NULL,
  roll_number   VARCHAR(30)     NULL,
  role          ENUM('student', 'kitchen', 'pickup', 'admin')
                                NOT NULL DEFAULT 'student',
  is_active     BOOLEAN         NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP
                                ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_roll_number (roll_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. categories
-- Organizes menu items (e.g., Snacks, Fast Food, Tea & Coffee).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
  id            INT UNSIGNED    NOT NULL AUTO_INCREMENT,
  name          VARCHAR(60)     NOT NULL,
  display_order INT UNSIGNED    NOT NULL DEFAULT 0,
  is_active     BOOLEAN         NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_categories_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. menu_items
-- Stores food items, current price, and live available inventory.
--
-- IMPORTANT INVENTORY RULE:
-- stock_qty strictly represents CURRENTLY AVAILABLE stock AFTER active
-- reservations and confirmed paid orders have already been deducted.
-- When restocking, always increment (stock_qty = stock_qty + ?) so active
-- checkout reservations are never overwritten.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS menu_items (
  id            INT UNSIGNED    NOT NULL AUTO_INCREMENT,
  category_id   INT UNSIGNED    NOT NULL,
  name          VARCHAR(100)    NOT NULL,
  description   VARCHAR(255)    NULL,
  price         DECIMAL(10, 2)  NOT NULL,
  stock_qty     INT UNSIGNED    NOT NULL DEFAULT 0,
  is_available  BOOLEAN         NOT NULL DEFAULT TRUE,
  image_url     VARCHAR(255)    NULL,
  created_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP
                                ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  KEY idx_menu_items_category_available (category_id, is_available),
  CONSTRAINT fk_menu_items_category
    FOREIGN KEY (category_id) REFERENCES categories (id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT chk_menu_items_price_nonneg CHECK (price >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. orders
-- Tracks order lifecycle separately from payment status.
-- Reservation hold window: 5 minutes (enforced by backend via
-- reservation_expires_at = NOW() + INTERVAL 5 MINUTE).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
  id                     INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  order_code             VARCHAR(30)    NOT NULL,
  user_id                INT UNSIGNED   NOT NULL,
  status                 ENUM(
                           'pending_payment',
                           'paid',
                           'preparing',
                           'ready',
                           'collected',
                           'expired',
                           'cancelled'
                         )              NOT NULL DEFAULT 'pending_payment',
  total_amount           DECIMAL(10, 2) NOT NULL,
  reservation_expires_at DATETIME       NULL,
  notes                  VARCHAR(255)   NULL,
  paid_at                DATETIME       NULL,
  preparing_at           DATETIME       NULL,
  ready_at               DATETIME       NULL,
  collected_at           DATETIME       NULL,
  created_at             TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP
                                        ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_orders_order_code (order_code),
  KEY idx_orders_status_created (status, created_at),
  KEY idx_orders_user_created (user_id, created_at),
  CONSTRAINT fk_orders_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT chk_orders_total_nonneg CHECK (total_amount >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. order_items
-- Preserves item_name, unit_price, and line_total at the time of purchase
-- so future menu edits never alter historical orders or receipts.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_items (
  id            INT UNSIGNED    NOT NULL AUTO_INCREMENT,
  order_id      INT UNSIGNED    NOT NULL,
  menu_item_id  INT UNSIGNED    NOT NULL,
  item_name     VARCHAR(100)    NOT NULL,
  unit_price    DECIMAL(10, 2)  NOT NULL,
  quantity      INT UNSIGNED    NOT NULL,
  line_total    DECIMAL(10, 2)  NOT NULL,

  PRIMARY KEY (id),
  KEY idx_order_items_order (order_id),
  CONSTRAINT fk_order_items_order
    FOREIGN KEY (order_id) REFERENCES orders (id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT fk_order_items_menu_item
    FOREIGN KEY (menu_item_id) REFERENCES menu_items (id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT chk_order_items_price_nonneg CHECK (unit_price >= 0),
  CONSTRAINT chk_order_items_qty_pos CHECK (quantity > 0),
  CONSTRAINT chk_order_items_line_total_nonneg CHECK (line_total >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. inventory_reservations
-- Tracks temporary 5-minute stock holds during checkout.
--
-- IMPORTANT RULES (enforced in backend MySQL transactions):
-- - active:   Stock already deducted from menu_items.stock_qty; awaiting payment.
-- - consumed: Payment succeeded BEFORE expiry; stock stays deducted permanently.
-- - released: Payment expired/cancelled (or late payment arrived after expiry);
--             stock is returned EXACTLY ONCE when changing active -> released.
-- - Never confirm an order as paid unless all rows are active AND expires_at > NOW().
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_reservations (
  id            INT UNSIGNED    NOT NULL AUTO_INCREMENT,
  order_id      INT UNSIGNED    NOT NULL,
  menu_item_id  INT UNSIGNED    NOT NULL,
  quantity      INT UNSIGNED    NOT NULL,
  status        ENUM('active', 'consumed', 'released')
                                NOT NULL DEFAULT 'active',
  expires_at    DATETIME        NOT NULL,
  created_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP
                                ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_res_order_item (order_id, menu_item_id),
  KEY idx_res_status_expires (status, expires_at),
  CONSTRAINT fk_res_order
    FOREIGN KEY (order_id) REFERENCES orders (id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT fk_res_menu_item
    FOREIGN KEY (menu_item_id) REFERENCES menu_items (id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT chk_res_qty_pos CHECK (quantity > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. payments
-- Separate payment attempts/records (allows retries & future Razorpay support).
-- provider starts as 'mock' until real payment gateway integration is approved.
--
-- Note: On late payment success after reservation expiry, payment is still
-- recorded as 'success' (money was received), the order remains 'expired',
-- and an automatic refund request is inserted into refunds.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
  id                  INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  order_id            INT UNSIGNED   NOT NULL,
  provider            ENUM('mock', 'razorpay')
                                     NOT NULL DEFAULT 'mock',
  provider_payment_id VARCHAR(100)   NULL,
  amount              DECIMAL(10, 2) NOT NULL,
  status              ENUM('initiated', 'success', 'failed')
                                     NOT NULL DEFAULT 'initiated',
  failure_reason      VARCHAR(255)   NULL,
  paid_at             DATETIME       NULL,
  created_at          TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP
                                     ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_payments_provider_id (provider_payment_id),
  KEY idx_payments_order_status (order_id, status),
  CONSTRAINT fk_payments_order
    FOREIGN KEY (order_id) REFERENCES orders (id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT chk_payments_amount_nonneg CHECK (amount >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. refunds
-- Tracks refund requests and admin processing separately from orders/payments.
--
-- Backend invariant: SUM(amount) of non-rejected refunds for a payment must
-- never exceed payments.amount.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS refunds (
  id                 INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  order_id           INT UNSIGNED   NOT NULL,
  payment_id         INT UNSIGNED   NOT NULL,
  requested_by       INT UNSIGNED   NOT NULL,
  processed_by       INT UNSIGNED   NULL,
  amount             DECIMAL(10, 2) NOT NULL,
  reason             VARCHAR(255)   NOT NULL,
  status             ENUM('requested', 'approved', 'rejected', 'processed')
                                    NOT NULL DEFAULT 'requested',
  provider_refund_id VARCHAR(100)   NULL,
  processed_at       DATETIME       NULL,
  created_at         TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP
                                    ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_refunds_provider_id (provider_refund_id),
  KEY idx_refunds_status_created (status, created_at),
  CONSTRAINT fk_refunds_order
    FOREIGN KEY (order_id) REFERENCES orders (id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT fk_refunds_payment
    FOREIGN KEY (payment_id) REFERENCES payments (id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT fk_refunds_requested_by
    FOREIGN KEY (requested_by) REFERENCES users (id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT fk_refunds_processed_by
    FOREIGN KEY (processed_by) REFERENCES users (id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT chk_refunds_amount_pos CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
