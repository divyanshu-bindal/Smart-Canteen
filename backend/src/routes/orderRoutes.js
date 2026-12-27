const crypto = require('crypto');
const express = require('express');
const { pool } = require('../config/db');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

const RESERVATION_MINUTES = 5;
const MAX_ITEM_QUANTITY = 100;
const COLLEGE_ID_PATTERN = /^[A-Za-z0-9-]+$/;

// Valid statuses shown on the Kitchen Dashboard (oldest orders first)
const KITCHEN_STATUSES = ['pending_payment', 'paid', 'preparing', 'ready'];

// Allowed Kitchen & Pickup Dashboard status transitions.
// Unpaid orders (pending_payment) cannot enter kitchen preparation.
const ALLOWED_KITCHEN_TRANSITIONS = {
  paid: ['preparing'],
  preparing: ['ready'],
  ready: ['collected'],
};

function createHttpError(status, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  Object.assign(err, extra);
  return err;
}

function toPaise(priceValue) {
  const numeric = Number(priceValue);
  if (Number.isNaN(numeric) || numeric < 0) {
    throw createHttpError(500, 'Invalid menu item price in database');
  }
  return Math.round(numeric * 100);
}

function formatPaise(paise) {
  return (paise / 100).toFixed(2);
}

function validateOrderPayload(body) {
  if (!body || typeof body !== 'object') {
    throw createHttpError(400, 'Invalid request body');
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    throw createHttpError(400, 'Your cart must contain at least one item.');
  }

  // Merge duplicate menuItemId entries so inventory_reservations stays unique per item
  const qtyByItemId = new Map();

  for (const rawItem of body.items) {
    if (!rawItem || typeof rawItem !== 'object') {
      throw createHttpError(400, 'Each cart item must be a valid object.');
    }

    const menuItemId = Number(rawItem.menuItemId);
    const quantity = Number(rawItem.quantity);

    if (!Number.isInteger(menuItemId) || menuItemId <= 0) {
      throw createHttpError(400, 'Invalid menu item ID.');
    }

    if (
      !Number.isInteger(quantity) ||
      quantity <= 0 ||
      quantity > MAX_ITEM_QUANTITY
    ) {
      throw createHttpError(
        400,
        `Quantity for each item must be a whole number between 1 and ${MAX_ITEM_QUANTITY}.`
      );
    }

    const nextQty = (qtyByItemId.get(menuItemId) || 0) + quantity;
    if (nextQty > MAX_ITEM_QUANTITY) {
      throw createHttpError(
        400,
        `Total quantity for an item cannot exceed ${MAX_ITEM_QUANTITY}.`
      );
    }

    qtyByItemId.set(menuItemId, nextQty);
  }

  // Sort by menuItemId ascending to prevent deadlocks across simultaneous orders
  const normalizedItems = Array.from(qtyByItemId, ([menuItemId, quantity]) => ({
    menuItemId,
    quantity,
  })).sort((a, b) => a.menuItemId - b.menuItemId);

  return { items: normalizedItems };
}

// Reuses existing users table without schema changes until authentication is added.
// Guest/checkout students get a non-loginable password hash placeholder.
async function findOrCreateStudent(connection, studentName, collegeId) {
  const placeholderEmail = `${collegeId.toLowerCase()}@student.jiet.local`;

  const [existingRows] = await connection.query(
    `SELECT id, full_name, role, is_active
     FROM users
     WHERE roll_number = ? OR email = ?
     LIMIT 1
     FOR UPDATE`,
    [collegeId, placeholderEmail]
  );

  if (existingRows.length > 0) {
    const existing = existingRows[0];
    if (existing.role !== 'student' || !existing.is_active) {
      throw createHttpError(
        403,
        'This college ID cannot be used for student checkout.'
      );
    }
    return {
      userId: existing.id,
      displayName: studentName,
    };
  }

  const nonLoginHash = `!checkout-no-login-${crypto.randomBytes(16).toString('hex')}`;

  await connection.query(
    `INSERT IGNORE INTO users (full_name, email, password_hash, roll_number, role, is_active)
     VALUES (?, ?, ?, ?, 'student', TRUE)`,
    [studentName, placeholderEmail, nonLoginHash, collegeId]
  );

  const [createdRows] = await connection.query(
    `SELECT id, role, is_active
     FROM users
     WHERE roll_number = ? OR email = ?
     LIMIT 1`,
    [collegeId, placeholderEmail]
  );

  if (createdRows.length === 0) {
    throw createHttpError(500, 'Failed to create student record for checkout.');
  }

  const created = createdRows[0];
  if (created.role !== 'student' || !created.is_active) {
    throw createHttpError(
      403,
      'This college ID cannot be used for student checkout.'
    );
  }

  return {
    userId: created.id,
    displayName: studentName,
  };
}

// POST /api/orders
// Validates cart, locks & reserves stock atomically, and creates a pending_payment order for the logged-in student
router.post('/', authenticate, authorize('student'), async (req, res) => {
  let payload;
  try {
    payload = validateOrderPayload(req.body);
  } catch (validationError) {
    return res.status(validationError.status || 400).json({
      status: 'error',
      message: validationError.message,
    });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Use a single MySQL timestamp so order and reservation deadlines match exactly
    const [[timeRow]] = await connection.query(
      'SELECT DATE_ADD(NOW(), INTERVAL ? MINUTE) AS expires_at',
      [RESERVATION_MINUTES]
    );
    const expiresAt = timeRow.expires_at;

    const preparedItems = [];
    let totalPaise = 0;

    for (const requested of payload.items) {
      // Lock the menu item row to prevent concurrent overselling
      const [rows] = await connection.query(
        `SELECT
           m.id,
           m.name,
           m.price,
           m.stock_qty,
           m.is_available,
           c.is_active AS category_active
         FROM menu_items m
         INNER JOIN categories c ON m.category_id = c.id
         WHERE m.id = ?
         FOR UPDATE`,
        [requested.menuItemId]
      );

      if (rows.length === 0) {
        throw createHttpError(
          404,
          `Menu item #${requested.menuItemId} was not found.`
        );
      }

      const item = rows[0];
      if (!item.is_available || !item.category_active) {
        throw createHttpError(409, `"${item.name}" is currently unavailable.`, {
          code: 'ITEM_UNAVAILABLE',
          menuItemId: item.id,
        });
      }

      if (item.stock_qty < requested.quantity) {
        throw createHttpError(
          409,
          `Insufficient stock for "${item.name}". Available: ${item.stock_qty}, requested: ${requested.quantity}.`,
          {
            code: 'INSUFFICIENT_STOCK',
            menuItemId: item.id,
            availableStock: item.stock_qty,
          }
        );
      }

      // Atomic conditional stock deduction
      const [updateResult] = await connection.query(
        `UPDATE menu_items
         SET stock_qty = stock_qty - ?
         WHERE id = ? AND is_available = TRUE AND stock_qty >= ?`,
        [requested.quantity, item.id, requested.quantity]
      );

      if (updateResult.affectedRows !== 1) {
        throw createHttpError(
          409,
          `Insufficient stock for "${item.name}". Please review your cart.`,
          {
            code: 'INSUFFICIENT_STOCK',
            menuItemId: item.id,
          }
        );
      }

      const unitPaise = toPaise(item.price);
      const linePaise = unitPaise * requested.quantity;
      totalPaise += linePaise;

      preparedItems.push({
        menuItemId: item.id,
        name: item.name,
        unitPrice: formatPaise(unitPaise),
        quantity: requested.quantity,
        lineTotal: formatPaise(linePaise),
      });
    }

    const userId = req.user.id;
    const displayName = req.user.fullName;
    const studentCollegeId = req.user.collegeId || `USER-${userId}`;

    const totalAmount = formatPaise(totalPaise);
    const tempOrderCode = `TMP-${crypto.randomUUID().slice(0, 12)}`;

    const [orderResult] = await connection.query(
      `INSERT INTO orders (order_code, user_id, status, total_amount, reservation_expires_at, notes)
       VALUES (?, ?, 'pending_payment', ?, ?, ?)`,
      [
        tempOrderCode,
        userId,
        totalAmount,
        expiresAt,
        `Checkout by ${displayName} (${studentCollegeId})`,
      ]
    );

    const orderId = orderResult.insertId;
    const orderCode = `JIET-${1000 + orderId}`;

    await connection.query(
      'UPDATE orders SET order_code = ? WHERE id = ?',
      [orderCode, orderId]
    );

    for (const item of preparedItems) {
      await connection.query(
        `INSERT INTO order_items (order_id, menu_item_id, item_name, unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          item.menuItemId,
          item.name,
          item.unitPrice,
          item.quantity,
          item.lineTotal,
        ]
      );

      await connection.query(
        `INSERT INTO inventory_reservations (order_id, menu_item_id, quantity, status, expires_at)
         VALUES (?, ?, ?, 'active', ?)`,
        [orderId, item.menuItemId, item.quantity, expiresAt]
      );
    }

    // Create initial payment record (mock provider until real payments are approved)
    await connection.query(
      `INSERT INTO payments (order_id, provider, amount, status)
       VALUES (?, 'mock', ?, 'initiated')`,
      [orderId, totalAmount]
    );

    await connection.commit();

    return res.status(201).json({
      status: 'ok',
      message: 'Order created and stock reserved',
      order: {
        id: orderId,
        orderCode,
        status: 'pending_payment',
        studentName: displayName,
        collegeId: studentCollegeId,
        totalAmount,
        reservationExpiresAt: expiresAt,
        items: preparedItems,
      },
    });
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error('Order rollback failed:', rollbackError.code || rollbackError.message);
    }

    if (error.status) {
      return res.status(error.status).json({
        status: 'error',
        code: error.code,
        message: error.message,
      });
    }

    console.error('Order creation failed:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to create order. Please try again.',
    });
  } finally {
    connection.release();
  }
});

// GET /api/orders
// Staff/admin only: returns active kitchen/pickup orders with their items
router.get('/', authenticate, authorize('kitchen', 'pickup', 'admin'), async (req, res) => {
  try {
    const [orderRows] = await pool.query(
      `SELECT
         o.id,
         o.order_code,
         o.status,
         o.total_amount,
         o.created_at,
         o.preparing_at,
         o.ready_at
       FROM orders o
       WHERE o.status IN (?, ?, ?, ?)
       ORDER BY o.created_at ASC, o.id ASC`,
      KITCHEN_STATUSES
    );

    if (orderRows.length === 0) {
      return res.json({
        status: 'ok',
        count: 0,
        orders: [],
      });
    }

    const orderIds = orderRows.map((row) => row.id);
    const [itemRows] = await pool.query(
      `SELECT
         id,
         order_id,
         menu_item_id,
         item_name,
         unit_price,
         quantity,
         line_total
       FROM order_items
       WHERE order_id IN (?)
       ORDER BY id ASC`,
      [orderIds]
    );

    const itemsByOrderId = new Map();
    for (const item of itemRows) {
      const list = itemsByOrderId.get(item.order_id) || [];
      list.push({
        id: item.id,
        menuItemId: item.menu_item_id,
        name: item.item_name,
        unitPrice: item.unit_price,
        quantity: item.quantity,
        lineTotal: item.line_total,
      });
      itemsByOrderId.set(item.order_id, list);
    }

    const orders = orderRows.map((order) => ({
      id: order.id,
      orderCode: order.order_code,
      status: order.status,
      totalAmount: order.total_amount,
      createdAt: order.created_at,
      preparingAt: order.preparing_at,
      readyAt: order.ready_at,
      items: itemsByOrderId.get(order.id) || [],
    }));

    return res.json({
      status: 'ok',
      count: orders.length,
      orders,
    });
  } catch (error) {
    console.error('Failed to fetch kitchen orders:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to load incoming orders.',
    });
  }
});

// GET /api/orders/my
// Student only: returns ONLY the logged-in student's own orders
router.get('/my', authenticate, authorize('student'), async (req, res) => {
  try {
    const [orderRows] = await pool.query(
      `SELECT
         o.id,
         o.order_code,
         o.status,
         o.total_amount,
         o.reservation_expires_at,
         o.created_at,
         o.paid_at,
         o.preparing_at,
         o.ready_at,
         o.collected_at,
         u.full_name AS student_name,
         u.roll_number AS college_id
       FROM orders o
       INNER JOIN users u ON o.user_id = u.id
       WHERE o.user_id = ?
       ORDER BY o.created_at DESC, o.id DESC`,
      [req.user.id]
    );

    if (orderRows.length === 0) {
      return res.json({ status: 'ok', count: 0, orders: [] });
    }

    const orderIds = orderRows.map((row) => row.id);
    const [itemRows] = await pool.query(
      `SELECT
         id,
         order_id,
         menu_item_id,
         item_name,
         unit_price,
         quantity,
         line_total
       FROM order_items
       WHERE order_id IN (?)
       ORDER BY id ASC`,
      [orderIds]
    );

    const itemsByOrderId = new Map();
    for (const item of itemRows) {
      const list = itemsByOrderId.get(item.order_id) || [];
      list.push({
        id: item.id,
        menuItemId: item.menu_item_id,
        name: item.item_name,
        unitPrice: item.unit_price,
        quantity: item.quantity,
        lineTotal: item.line_total,
      });
      itemsByOrderId.set(item.order_id, list);
    }

    const orders = orderRows.map((order) => ({
      id: order.id,
      orderCode: order.order_code,
      status: order.status,
      studentName: order.student_name,
      collegeId: order.college_id,
      totalAmount: order.total_amount,
      reservationExpiresAt: order.reservation_expires_at,
      createdAt: order.created_at,
      paidAt: order.paid_at,
      preparingAt: order.preparing_at,
      readyAt: order.ready_at,
      collectedAt: order.collected_at,
      items: itemsByOrderId.get(order.id) || [],
    }));

    return res.json({ status: 'ok', count: orders.length, orders });
  } catch (error) {
    console.error('Failed to fetch student orders:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to load your orders.',
    });
  }
});

// GET /api/orders/student/:collegeId
// Returns ONLY orders belonging to the supplied student college ID.
// Students may only query their own college ID; admins may query any student.
router.get(
  '/student/:collegeId',
  authenticate,
  authorize('student', 'admin'),
  async (req, res) => {
  const collegeId =
    typeof req.params.collegeId === 'string'
      ? req.params.collegeId.trim().toUpperCase()
      : '';

  if (
    req.user.role === 'student' &&
    (!req.user.collegeId || req.user.collegeId.toUpperCase() !== collegeId)
  ) {
    return res.status(403).json({
      status: 'error',
      code: 'FORBIDDEN',
      message: 'You can only view your own orders.',
    });
  }

  if (
    collegeId.length < 3 ||
    collegeId.length > 30 ||
    !COLLEGE_ID_PATTERN.test(collegeId)
  ) {
    return res.status(400).json({
      status: 'error',
      message: 'Please provide a valid college ID (3 to 30 letters, numbers, or hyphens).',
    });
  }

  try {
    const [orderRows] = await pool.query(
      `SELECT
         o.id,
         o.order_code,
         o.status,
         o.total_amount,
         o.reservation_expires_at,
         o.created_at,
         o.paid_at,
         o.preparing_at,
         o.ready_at,
         o.collected_at,
         u.full_name AS student_name,
         u.roll_number AS college_id
       FROM orders o
       INNER JOIN users u ON o.user_id = u.id
       WHERE u.roll_number = ?
         AND u.role = 'student'
       ORDER BY o.created_at DESC, o.id DESC`,
      [collegeId]
    );

    if (orderRows.length === 0) {
      return res.json({
        status: 'ok',
        count: 0,
        orders: [],
      });
    }

    const orderIds = orderRows.map((row) => row.id);
    const [itemRows] = await pool.query(
      `SELECT
         id,
         order_id,
         menu_item_id,
         item_name,
         unit_price,
         quantity,
         line_total
       FROM order_items
       WHERE order_id IN (?)
       ORDER BY id ASC`,
      [orderIds]
    );

    const itemsByOrderId = new Map();
    for (const item of itemRows) {
      const list = itemsByOrderId.get(item.order_id) || [];
      list.push({
        id: item.id,
        menuItemId: item.menu_item_id,
        name: item.item_name,
        unitPrice: item.unit_price,
        quantity: item.quantity,
        lineTotal: item.line_total,
      });
      itemsByOrderId.set(item.order_id, list);
    }

    const orders = orderRows.map((order) => ({
      id: order.id,
      orderCode: order.order_code,
      status: order.status,
      studentName: order.student_name,
      collegeId: order.college_id,
      totalAmount: order.total_amount,
      reservationExpiresAt: order.reservation_expires_at,
      createdAt: order.created_at,
      paidAt: order.paid_at,
      preparingAt: order.preparing_at,
      readyAt: order.ready_at,
      collectedAt: order.collected_at,
      items: itemsByOrderId.get(order.id) || [],
    }));

    return res.json({
      status: 'ok',
      count: orders.length,
      orders,
    });
  } catch (error) {
    console.error('Failed to fetch student orders:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to load your orders.',
    });
  }
});

// GET /api/orders/:id
// Returns one specific order. Students may only access their own orders.
router.get('/:id', authenticate, async (req, res) => {
  const orderId = Number(req.params.id);

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid order ID.',
    });
  }

  try {
    const [orderRows] = await pool.query(
      `SELECT
         o.id,
         o.user_id,
         o.order_code,
         o.status,
         o.total_amount,
         o.reservation_expires_at,
         o.created_at,
         o.paid_at,
         o.preparing_at,
         o.ready_at,
         o.collected_at,
         u.full_name AS student_name,
         u.roll_number AS college_id
       FROM orders o
       INNER JOIN users u ON o.user_id = u.id
       WHERE o.id = ?
       LIMIT 1`,
      [orderId]
    );

    if (orderRows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: `Order #${orderId} was not found.`,
      });
    }

    const order = orderRows[0];

    if (req.user.role === 'student' && order.user_id !== req.user.id) {
      return res.status(403).json({
        status: 'error',
        code: 'FORBIDDEN',
        message: 'You do not have permission to view this order.',
      });
    }
    const [itemRows] = await pool.query(
      `SELECT
         id,
         menu_item_id,
         item_name,
         unit_price,
         quantity,
         line_total
       FROM order_items
       WHERE order_id = ?
       ORDER BY id ASC`,
      [orderId]
    );

    return res.json({
      status: 'ok',
      order: {
        id: order.id,
        orderCode: order.order_code,
        status: order.status,
        studentName: order.student_name,
        collegeId: order.college_id,
        totalAmount: order.total_amount,
        reservationExpiresAt: order.reservation_expires_at,
        createdAt: order.created_at,
        paidAt: order.paid_at,
        preparingAt: order.preparing_at,
        readyAt: order.ready_at,
        collectedAt: order.collected_at,
        items: itemRows.map((item) => ({
          id: item.id,
          menuItemId: item.menu_item_id,
          name: item.item_name,
          unitPrice: item.unit_price,
          quantity: item.quantity,
          lineTotal: item.line_total,
        })),
      },
    });
  } catch (error) {
    console.error('Failed to fetch order details:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to load order status.',
    });
  }
});

// PATCH /api/orders/:id/status
// Role-restricted status updates:
//   kitchen/admin: preparing, ready
//   pickup/admin:  collected
router.patch(
  '/:id/status',
  authenticate,
  authorize('kitchen', 'pickup', 'admin'),
  async (req, res) => {
  const orderId = Number(req.params.id);
  const nextStatus =
    typeof req.body?.status === 'string' ? req.body.status.trim() : '';

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid order ID.',
    });
  }

  if (
    nextStatus !== 'preparing' &&
    nextStatus !== 'ready' &&
    nextStatus !== 'collected'
  ) {
    return res.status(400).json({
      status: 'error',
      message: 'Status must be "preparing", "ready", or "collected".',
    });
  }

  if (
    (nextStatus === 'preparing' || nextStatus === 'ready') &&
    req.user.role !== 'kitchen' &&
    req.user.role !== 'admin'
  ) {
    return res.status(403).json({
      status: 'error',
      code: 'FORBIDDEN',
      message: 'Only kitchen staff or admin can update preparation status.',
    });
  }

  if (
    nextStatus === 'collected' &&
    req.user.role !== 'pickup' &&
    req.user.role !== 'admin'
  ) {
    return res.status(403).json({
      status: 'error',
      code: 'FORBIDDEN',
      message: 'Only pickup staff or admin can mark orders as collected.',
    });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT id, order_code, status
       FROM orders
       WHERE id = ?
       FOR UPDATE`,
      [orderId]
    );

    if (rows.length === 0) {
      throw createHttpError(404, `Order #${orderId} was not found.`);
    }

    const currentOrder = rows[0];
    const allowedNext = ALLOWED_KITCHEN_TRANSITIONS[currentOrder.status] || [];

    if (!allowedNext.includes(nextStatus)) {
      throw createHttpError(
        409,
        `Invalid status transition from "${currentOrder.status}" to "${nextStatus}".`,
        { code: 'INVALID_STATUS_TRANSITION' }
      );
    }

    const timestampColumn =
      nextStatus === 'preparing'
        ? 'preparing_at'
        : nextStatus === 'ready'
          ? 'ready_at'
          : 'collected_at';

    await connection.query(
      `UPDATE orders
       SET status = ?, ${timestampColumn} = NOW()
       WHERE id = ?`,
      [nextStatus, orderId]
    );

    const [[updatedOrder]] = await connection.query(
      `SELECT id, order_code, status, preparing_at, ready_at, collected_at
       FROM orders
       WHERE id = ?`,
      [orderId]
    );

    await connection.commit();

    return res.json({
      status: 'ok',
      message: `Order ${updatedOrder.order_code} marked as ${nextStatus}.`,
      order: {
        id: updatedOrder.id,
        orderCode: updatedOrder.order_code,
        status: updatedOrder.status,
        preparingAt: updatedOrder.preparing_at,
        readyAt: updatedOrder.ready_at,
        collectedAt: updatedOrder.collected_at,
      },
    });
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error(
        'Status update rollback failed:',
        rollbackError.code || rollbackError.message
      );
    }

    if (error.status) {
      return res.status(error.status).json({
        status: 'error',
        code: error.code,
        message: error.message,
      });
    }

    console.error('Failed to update order status:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update order status.',
    });
  } finally {
    connection.release();
  }
});

module.exports = router;
