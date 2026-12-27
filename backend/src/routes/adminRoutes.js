const express = require('express');
const { pool } = require('../config/db');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

const MAX_STOCK_QTY = 100000;
const MAX_PRICE = 100000;
const ALL_ORDER_STATUSES = [
  'pending_payment',
  'paid',
  'preparing',
  'ready',
  'collected',
  'expired',
  'cancelled',
];

// Protect EVERY route in this router with JWT authentication + admin RBAC
router.use(authenticate, authorize('admin'));

function parsePositiveInt(value) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    return null;
  }
  return num;
}

function parsePrice(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > MAX_PRICE) {
    return null;
  }
  return Math.round(num * 100) / 100;
}

function parseOptionalText(value, maxLength) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > maxLength) {
    return undefined;
  }
  return trimmed;
}

// ----------------------------------------------------------------------------
// Categories (for menu management dropdown)
// ----------------------------------------------------------------------------
router.get('/categories', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name, display_order, is_active
       FROM categories
       ORDER BY display_order ASC, name ASC`
    );

    return res.json({
      status: 'ok',
      categories: rows.map((row) => ({
        id: row.id,
        name: row.name,
        displayOrder: row.display_order,
        isActive: Boolean(row.is_active),
      })),
    });
  } catch (error) {
    console.error('Admin failed to load categories:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to load categories.',
    });
  }
});

// ----------------------------------------------------------------------------
// Menu Management
// ----------------------------------------------------------------------------

// GET /api/admin/menu — list ALL menu items (including disabled items)
router.get('/menu', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT
         m.id,
         m.category_id,
         c.name AS category,
         c.is_active AS category_active,
         m.name,
         m.description,
         m.price,
         m.stock_qty,
         m.is_available,
         m.image_url,
         m.created_at,
         m.updated_at
       FROM menu_items m
       INNER JOIN categories c ON m.category_id = c.id
       ORDER BY c.display_order ASC, m.name ASC`
    );

    return res.json({
      status: 'ok',
      count: rows.length,
      items: rows.map((row) => ({
        id: row.id,
        categoryId: row.category_id,
        category: row.category,
        categoryActive: Boolean(row.category_active),
        name: row.name,
        description: row.description,
        price: Number(row.price).toFixed(2),
        stockQty: row.stock_qty,
        isAvailable: Boolean(row.is_available),
        imageUrl: row.image_url,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
    });
  } catch (error) {
    console.error('Admin failed to load menu items:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to load menu items.',
    });
  }
});

// POST /api/admin/menu — create a new menu item
router.post('/menu', async (req, res) => {
  const categoryId = parsePositiveInt(req.body?.categoryId);
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const description = parseOptionalText(req.body?.description, 255);
  const imageUrl = parseOptionalText(req.body?.imageUrl, 255);
  const price = parsePrice(req.body?.price);
  const stockQtyRaw =
    req.body?.stockQty === undefined || req.body?.stockQty === ''
      ? 0
      : Number(req.body.stockQty);
  const isAvailable =
    req.body?.isAvailable === undefined ? true : req.body.isAvailable;

  if (!categoryId) {
    return res.status(400).json({
      status: 'error',
      message: 'Please select a valid category.',
    });
  }

  if (name.length < 2 || name.length > 100) {
    return res.status(400).json({
      status: 'error',
      message: 'Item name must be between 2 and 100 characters.',
    });
  }

  if (description === undefined) {
    return res.status(400).json({
      status: 'error',
      message: 'Description must be 255 characters or fewer.',
    });
  }

  if (imageUrl === undefined) {
    return res.status(400).json({
      status: 'error',
      message: 'Image URL must be 255 characters or fewer.',
    });
  }

  if (price === null) {
    return res.status(400).json({
      status: 'error',
      message: `Price must be a valid number between 0 and ${MAX_PRICE}.`,
    });
  }

  if (
    !Number.isInteger(stockQtyRaw) ||
    stockQtyRaw < 0 ||
    stockQtyRaw > MAX_STOCK_QTY
  ) {
    return res.status(400).json({
      status: 'error',
      message: `Initial stock must be a whole number between 0 and ${MAX_STOCK_QTY}.`,
    });
  }

  if (typeof isAvailable !== 'boolean') {
    return res.status(400).json({
      status: 'error',
      message: 'Availability must be a boolean value.',
    });
  }

  try {
    const [catRows] = await pool.query(
      'SELECT id, name FROM categories WHERE id = ? LIMIT 1',
      [categoryId]
    );
    if (catRows.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Selected category does not exist.',
      });
    }

    const [result] = await pool.query(
      `INSERT INTO menu_items (category_id, name, description, price, stock_qty, is_available, image_url)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        categoryId,
        name,
        description,
        price.toFixed(2),
        stockQtyRaw,
        isAvailable,
        imageUrl,
      ]
    );

    const [[created]] = await pool.query(
      `SELECT
         m.id,
         m.category_id,
         c.name AS category,
         c.is_active AS category_active,
         m.name,
         m.description,
         m.price,
         m.stock_qty,
         m.is_available,
         m.image_url,
         m.created_at,
         m.updated_at
       FROM menu_items m
       INNER JOIN categories c ON m.category_id = c.id
       WHERE m.id = ?`,
      [result.insertId]
    );

    return res.status(201).json({
      status: 'ok',
      message: 'Menu item created successfully.',
      item: {
        id: created.id,
        categoryId: created.category_id,
        category: created.category,
        categoryActive: Boolean(created.category_active),
        name: created.name,
        description: created.description,
        price: Number(created.price).toFixed(2),
        stockQty: created.stock_qty,
        isAvailable: Boolean(created.is_available),
        imageUrl: created.image_url,
        createdAt: created.created_at,
        updatedAt: created.updated_at,
      },
    });
  } catch (error) {
    console.error('Admin failed to create menu item:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to create menu item.',
    });
  }
});

// PUT /api/admin/menu/:id — edit menu item details (stock managed via /inventory endpoint)
router.put('/menu/:id', async (req, res) => {
  const itemId = parsePositiveInt(req.params.id);
  if (!itemId) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid menu item ID.',
    });
  }

  const categoryId = parsePositiveInt(req.body?.categoryId);
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const description = parseOptionalText(req.body?.description, 255);
  const imageUrl = parseOptionalText(req.body?.imageUrl, 255);
  const price = parsePrice(req.body?.price);
  const isAvailable = req.body?.isAvailable;

  if (!categoryId) {
    return res.status(400).json({
      status: 'error',
      message: 'Please select a valid category.',
    });
  }

  if (name.length < 2 || name.length > 100) {
    return res.status(400).json({
      status: 'error',
      message: 'Item name must be between 2 and 100 characters.',
    });
  }

  if (description === undefined) {
    return res.status(400).json({
      status: 'error',
      message: 'Description must be 255 characters or fewer.',
    });
  }

  if (imageUrl === undefined) {
    return res.status(400).json({
      status: 'error',
      message: 'Image URL must be 255 characters or fewer.',
    });
  }

  if (price === null) {
    return res.status(400).json({
      status: 'error',
      message: `Price must be a valid number between 0 and ${MAX_PRICE}.`,
    });
  }

  if (typeof isAvailable !== 'boolean') {
    return res.status(400).json({
      status: 'error',
      message: 'Availability must be a boolean value.',
    });
  }

  try {
    const [existing] = await pool.query(
      'SELECT id FROM menu_items WHERE id = ? LIMIT 1',
      [itemId]
    );
    if (existing.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: `Menu item #${itemId} was not found.`,
      });
    }

    const [catRows] = await pool.query(
      'SELECT id FROM categories WHERE id = ? LIMIT 1',
      [categoryId]
    );
    if (catRows.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Selected category does not exist.',
      });
    }

    await pool.query(
      `UPDATE menu_items
       SET category_id = ?, name = ?, description = ?, price = ?, is_available = ?, image_url = ?
       WHERE id = ?`,
      [categoryId, name, description, price.toFixed(2), isAvailable, imageUrl, itemId]
    );

    const [[updated]] = await pool.query(
      `SELECT
         m.id,
         m.category_id,
         c.name AS category,
         c.is_active AS category_active,
         m.name,
         m.description,
         m.price,
         m.stock_qty,
         m.is_available,
         m.image_url,
         m.created_at,
         m.updated_at
       FROM menu_items m
       INNER JOIN categories c ON m.category_id = c.id
       WHERE m.id = ?`,
      [itemId]
    );

    return res.json({
      status: 'ok',
      message: 'Menu item updated successfully.',
      item: {
        id: updated.id,
        categoryId: updated.category_id,
        category: updated.category,
        categoryActive: Boolean(updated.category_active),
        name: updated.name,
        description: updated.description,
        price: Number(updated.price).toFixed(2),
        stockQty: updated.stock_qty,
        isAvailable: Boolean(updated.is_available),
        imageUrl: updated.image_url,
        createdAt: updated.created_at,
        updatedAt: updated.updated_at,
      },
    });
  } catch (error) {
    console.error('Admin failed to update menu item:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update menu item.',
    });
  }
});

// PATCH /api/admin/menu/:id/availability — enable or disable a menu item
router.patch('/menu/:id/availability', async (req, res) => {
  const itemId = parsePositiveInt(req.params.id);
  if (!itemId) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid menu item ID.',
    });
  }

  const isAvailable = req.body?.isAvailable;
  if (typeof isAvailable !== 'boolean') {
    return res.status(400).json({
      status: 'error',
      message: 'isAvailable must be a boolean value.',
    });
  }

  try {
    const [result] = await pool.query(
      'UPDATE menu_items SET is_available = ? WHERE id = ?',
      [isAvailable, itemId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        status: 'error',
        message: `Menu item #${itemId} was not found.`,
      });
    }

    return res.json({
      status: 'ok',
      message: isAvailable
        ? 'Menu item enabled.'
        : 'Menu item disabled.',
      item: {
        id: itemId,
        isAvailable,
      },
    });
  } catch (error) {
    console.error('Admin failed to toggle availability:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update item availability.',
    });
  }
});

// DELETE /api/admin/menu/:id — safely delete menu item if not referenced by orders/reservations
router.delete('/menu/:id', async (req, res) => {
  const itemId = parsePositiveInt(req.params.id);
  if (!itemId) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid menu item ID.',
    });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [existing] = await connection.query(
      'SELECT id, name FROM menu_items WHERE id = ? LIMIT 1 FOR UPDATE',
      [itemId]
    );
    if (existing.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        status: 'error',
        message: `Menu item #${itemId} was not found.`,
      });
    }

    const [[orderRef]] = await connection.query(
      'SELECT COUNT(*) AS cnt FROM order_items WHERE menu_item_id = ?',
      [itemId]
    );
    const [[resRef]] = await connection.query(
      'SELECT COUNT(*) AS cnt FROM inventory_reservations WHERE menu_item_id = ?',
      [itemId]
    );

    if (orderRef.cnt > 0 || resRef.cnt > 0) {
      await connection.rollback();
      return res.status(409).json({
        status: 'error',
        code: 'ITEM_IN_USE',
        message: `"${existing[0].name}" has existing order history and cannot be deleted. Disable it instead to hide it from the menu.`,
      });
    }

    await connection.query('DELETE FROM menu_items WHERE id = ?', [itemId]);
    await connection.commit();

    return res.json({
      status: 'ok',
      message: `Menu item "${existing[0].name}" deleted successfully.`,
      deletedId: itemId,
    });
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      // Ignore rollback errors
    }
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(409).json({
        status: 'error',
        code: 'ITEM_IN_USE',
        message:
          'This menu item is referenced by existing orders and cannot be deleted. Disable it instead.',
      });
    }
    console.error('Admin failed to delete menu item:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to delete menu item.',
    });
  } finally {
    connection.release();
  }
});

// ----------------------------------------------------------------------------
// Inventory Management
// ----------------------------------------------------------------------------

// GET /api/admin/inventory — view live stock & active reservations per menu item
router.get('/inventory', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT
         m.id,
         m.name,
         c.name AS category,
         m.price,
         m.stock_qty,
         m.is_available,
         COALESCE(r.active_reserved_qty, 0) AS active_reserved_qty,
         m.updated_at
       FROM menu_items m
       INNER JOIN categories c ON m.category_id = c.id
       LEFT JOIN (
         SELECT menu_item_id, SUM(quantity) AS active_reserved_qty
         FROM inventory_reservations
         WHERE status = 'active' AND expires_at > NOW()
         GROUP BY menu_item_id
       ) r ON r.menu_item_id = m.id
       ORDER BY c.display_order ASC, m.name ASC`
    );

    return res.json({
      status: 'ok',
      count: rows.length,
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        category: row.category,
        price: Number(row.price).toFixed(2),
        stockQty: row.stock_qty,
        activeReservedQty: Number(row.active_reserved_qty),
        isAvailable: Boolean(row.is_available),
        updatedAt: row.updated_at,
      })),
    });
  } catch (error) {
    console.error('Admin failed to load inventory:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to load inventory.',
    });
  }
});

// PATCH /api/admin/inventory/:id/stock — safe incremental restock or explicit stock set
router.patch('/inventory/:id/stock', async (req, res) => {
  const itemId = parsePositiveInt(req.params.id);
  if (!itemId) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid menu item ID.',
    });
  }

  const mode = req.body?.mode === 'set' ? 'set' : 'increment';

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [rows] = await connection.query(
      'SELECT id, name, stock_qty, is_available FROM menu_items WHERE id = ? LIMIT 1 FOR UPDATE',
      [itemId]
    );

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        status: 'error',
        message: `Menu item #${itemId} was not found.`,
      });
    }

    const current = rows[0];
    let nextStockQty;

    if (mode === 'increment') {
      const delta = Number(req.body?.delta);
      if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > MAX_STOCK_QTY) {
        await connection.rollback();
        return res.status(400).json({
          status: 'error',
          message: `Stock adjustment must be a non-zero whole number within ±${MAX_STOCK_QTY}.`,
        });
      }

      if (current.stock_qty + delta < 0) {
        await connection.rollback();
        return res.status(409).json({
          status: 'error',
          message: `Cannot reduce stock below 0 (current available stock: ${current.stock_qty}).`,
        });
      }

      if (current.stock_qty + delta > MAX_STOCK_QTY) {
        await connection.rollback();
        return res.status(400).json({
          status: 'error',
          message: `Resulting stock cannot exceed ${MAX_STOCK_QTY}.`,
        });
      }

      await connection.query(
        'UPDATE menu_items SET stock_qty = stock_qty + ? WHERE id = ?',
        [delta, itemId]
      );
      nextStockQty = current.stock_qty + delta;
    } else {
      const stockQty = Number(req.body?.stockQty);
      if (!Number.isInteger(stockQty) || stockQty < 0 || stockQty > MAX_STOCK_QTY) {
        await connection.rollback();
        return res.status(400).json({
          status: 'error',
          message: `Stock quantity must be a whole number between 0 and ${MAX_STOCK_QTY}.`,
        });
      }

      await connection.query(
        'UPDATE menu_items SET stock_qty = ? WHERE id = ?',
        [stockQty, itemId]
      );
      nextStockQty = stockQty;
    }

    await connection.commit();

    return res.json({
      status: 'ok',
      message: `Updated stock for "${current.name}" to ${nextStockQty}.`,
      item: {
        id: current.id,
        name: current.name,
        previousStockQty: current.stock_qty,
        stockQty: nextStockQty,
        isAvailable: Boolean(current.is_available),
      },
    });
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      // Ignore rollback errors
    }
    console.error('Admin failed to update stock:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update stock quantity.',
    });
  } finally {
    connection.release();
  }
});

// ----------------------------------------------------------------------------
// Order Overview (all statuses)
// ----------------------------------------------------------------------------

// GET /api/admin/orders?status=all|<status>&search=<query>
router.get('/orders', async (req, res) => {
  const statusFilter =
    typeof req.query.status === 'string'
      ? req.query.status.trim().toLowerCase()
      : 'all';
  const search =
    typeof req.query.search === 'string' ? req.query.search.trim() : '';

  if (statusFilter !== 'all' && !ALL_ORDER_STATUSES.includes(statusFilter)) {
    return res.status(400).json({
      status: 'error',
      message: `Invalid status filter. Allowed: all, ${ALL_ORDER_STATUSES.join(', ')}.`,
    });
  }

  try {
    // Status counts across all orders
    const [countRows] = await pool.query(
      'SELECT status, COUNT(*) AS cnt FROM orders GROUP BY status'
    );
    const counts = {
      all: 0,
      pending_payment: 0,
      paid: 0,
      preparing: 0,
      ready: 0,
      collected: 0,
      expired: 0,
      cancelled: 0,
    };
    for (const row of countRows) {
      counts[row.status] = Number(row.cnt);
      counts.all += Number(row.cnt);
    }

    const conditions = [];
    const params = [];

    if (statusFilter !== 'all') {
      conditions.push('o.status = ?');
      params.push(statusFilter);
    }

    if (search.length > 0) {
      conditions.push(
        '(o.order_code LIKE ? OR u.full_name LIKE ? OR u.roll_number LIKE ?)'
      );
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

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
         u.roll_number AS college_id,
         u.email AS student_email
       FROM orders o
       INNER JOIN users u ON o.user_id = u.id
       ${whereClause}
       ORDER BY o.created_at DESC, o.id DESC
       LIMIT 200`,
      params
    );

    if (orderRows.length === 0) {
      return res.json({
        status: 'ok',
        count: 0,
        counts,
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
        unitPrice: Number(item.unit_price).toFixed(2),
        quantity: item.quantity,
        lineTotal: Number(item.line_total).toFixed(2),
      });
      itemsByOrderId.set(item.order_id, list);
    }

    const orders = orderRows.map((order) => ({
      id: order.id,
      orderCode: order.order_code,
      status: order.status,
      totalAmount: Number(order.total_amount).toFixed(2),
      studentName: order.student_name,
      collegeId: order.college_id,
      studentEmail: order.student_email,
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
      counts,
      orders,
    });
  } catch (error) {
    console.error('Admin failed to load orders:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to load orders.',
    });
  }
});

module.exports = router;
