const { pool } = require('../config/db');

const EXPIRY_INTERVAL_MS = 30_000;

async function releaseExpiredOrder(orderId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Lock the order row and verify it is still pending_payment AND past its deadline
    const [orderRows] = await connection.query(
      `SELECT id, order_code
       FROM orders
       WHERE id = ?
         AND status = 'pending_payment'
         AND reservation_expires_at IS NOT NULL
         AND reservation_expires_at <= NOW()
       FOR UPDATE`,
      [orderId]
    );

    if (orderRows.length === 0) {
      await connection.rollback();
      return false;
    }

    const order = orderRows[0];

    // Lock all active reservations in menu_item_id order to prevent deadlocks
    const [reservations] = await connection.query(
      `SELECT id, menu_item_id, quantity
       FROM inventory_reservations
       WHERE order_id = ?
         AND status = 'active'
       ORDER BY menu_item_id ASC
       FOR UPDATE`,
      [order.id]
    );

    for (const reservation of reservations) {
      // Transition active -> released conditionally so stock can never be restored twice
      const [releaseResult] = await connection.query(
        `UPDATE inventory_reservations
         SET status = 'released'
         WHERE id = ?
           AND status = 'active'`,
        [reservation.id]
      );

      if (releaseResult.affectedRows === 1) {
        // Restore reserved quantity incrementally (never overwrite live stock_qty)
        await connection.query(
          `UPDATE menu_items
           SET stock_qty = stock_qty + ?
           WHERE id = ?`,
          [reservation.quantity, reservation.menu_item_id]
        );
      }
    }

    await connection.query(
      `UPDATE orders
       SET status = 'expired'
       WHERE id = ?
         AND status = 'pending_payment'`,
      [order.id]
    );

    await connection.query(
      `UPDATE payments
       SET status = 'failed',
           failure_reason = 'Checkout reservation expired'
       WHERE order_id = ?
         AND status = 'initiated'`,
      [order.id]
    );

    await connection.commit();
    return true;
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error(
        'Expiry rollback failed:',
        rollbackError.code || rollbackError.message
      );
    }
    throw error;
  } finally {
    connection.release();
  }
}

async function expireUnpaidOrders() {
  const [candidates] = await pool.query(
    `SELECT id
     FROM orders
     WHERE status = 'pending_payment'
       AND reservation_expires_at IS NOT NULL
       AND reservation_expires_at <= NOW()
     ORDER BY id ASC`
  );

  let expiredCount = 0;

  for (const row of candidates) {
    try {
      const expired = await releaseExpiredOrder(row.id);
      if (expired) {
        expiredCount += 1;
      }
    } catch (error) {
      console.error(
        `Failed to expire order #${row.id}:`,
        error.code || error.message
      );
    }
  }

  return { expiredCount };
}

function startOrderExpiryJob() {
  let running = false;

  async function runTick() {
    if (running) {
      return;
    }
    running = true;

    try {
      const { expiredCount } = await expireUnpaidOrders();
      if (expiredCount > 0) {
        console.log(
          `Expired ${expiredCount} unpaid order(s) and released reserved stock.`
        );
      }
    } catch (error) {
      console.error(
        'Order expiry check failed:',
        error.code || error.message
      );
    } finally {
      running = false;
    }
  }

  // Run once right away on startup, then every 30 seconds
  runTick();
  const intervalId = setInterval(runTick, EXPIRY_INTERVAL_MS);
  if (typeof intervalId.unref === 'function') {
    intervalId.unref();
  }

  return intervalId;
}

module.exports = {
  EXPIRY_INTERVAL_MS,
  expireUnpaidOrders,
  releaseExpiredOrder,
  startOrderExpiryJob,
};
