const crypto = require('crypto');
const { pool } = require('../config/db');

function createHttpError(status, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  Object.assign(err, extra);
  return err;
}

function generateMockPaymentId() {
  return `MOCK-PAY-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

async function processMockPayment({
  orderId,
  outcome,
  failureReason,
  requesterUserId,
}) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Lock the order row and evaluate expiry using MySQL's clock
    const [orderRows] = await connection.query(
      `SELECT
         id,
         user_id,
         order_code,
         status,
         total_amount,
         reservation_expires_at,
         paid_at,
         CASE
           WHEN reservation_expires_at IS NOT NULL AND reservation_expires_at > NOW()
           THEN 1
           ELSE 0
         END AS is_unexpired
       FROM orders
       WHERE id = ?
       FOR UPDATE`,
      [orderId]
    );

    if (orderRows.length === 0) {
      throw createHttpError(404, `Order #${orderId} was not found.`);
    }

    const order = orderRows[0];

    // Students may only pay for their own orders
    if (
      requesterUserId !== undefined &&
      order.user_id !== requesterUserId
    ) {
      throw createHttpError(
        403,
        'You do not have permission to pay for this order.',
        { code: 'FORBIDDEN' }
      );
    }

    // 2. Lock existing payment attempts for this order (for idempotency & retries)
    const [paymentRows] = await connection.query(
      `SELECT
         id,
         order_id,
         provider,
         provider_payment_id,
         amount,
         status,
         failure_reason,
         paid_at,
         created_at
       FROM payments
       WHERE order_id = ?
       ORDER BY id ASC
       FOR UPDATE`,
      [orderId]
    );

    const existingSuccess = paymentRows.find((p) => p.status === 'success');

    // 3. Idempotency: repeated success request on an already-paid order returns existing result
    if (order.status === 'paid' && existingSuccess) {
      if (outcome === 'success') {
        await connection.commit();
        return {
          httpStatus: 200,
          idempotent: true,
          message: `Payment was already confirmed for order ${order.order_code}.`,
          order: {
            id: order.id,
            orderCode: order.order_code,
            status: order.status,
            totalAmount: order.total_amount,
            paidAt: order.paid_at,
          },
          payment: {
            id: existingSuccess.id,
            orderId: existingSuccess.order_id,
            provider: existingSuccess.provider,
            providerPaymentId: existingSuccess.provider_payment_id,
            amount: existingSuccess.amount,
            status: existingSuccess.status,
            failureReason: existingSuccess.failure_reason,
            paidAt: existingSuccess.paid_at,
          },
        };
      }

      throw createHttpError(
        409,
        `Order ${order.order_code} is already paid and cannot be marked as failed.`,
        { code: 'ORDER_ALREADY_PAID' }
      );
    }

    // 4. Reject any order not in pending_payment (expired, collected, preparing, ready, cancelled, paid)
    if (order.status !== 'pending_payment') {
      throw createHttpError(
        409,
        `Cannot process payment for order ${order.order_code} with status "${order.status}".`,
        { code: 'INVALID_ORDER_STATUS' }
      );
    }

    // 5. Lock inventory reservations in menu_item_id order and verify all are active & unexpired
    const [reservations] = await connection.query(
      `SELECT
         id,
         menu_item_id,
         quantity,
         status,
         expires_at,
         CASE WHEN expires_at > NOW() THEN 1 ELSE 0 END AS is_unexpired
       FROM inventory_reservations
       WHERE order_id = ?
       ORDER BY menu_item_id ASC
       FOR UPDATE`,
      [orderId]
    );

    const hasValidReservation =
      order.is_unexpired === 1 &&
      reservations.length > 0 &&
      reservations.every((r) => r.status === 'active' && r.is_unexpired === 1);

    if (!hasValidReservation) {
      throw createHttpError(
        409,
        `Payment rejected: stock reservation for order ${order.order_code} has expired or is no longer active.`,
        { code: 'RESERVATION_EXPIRED' }
      );
    }

    // Reuse an initiated payment row if present; otherwise create a new retry attempt row
    const initiatedPayment = paymentRows.find((p) => p.status === 'initiated');

    if (outcome === 'success') {
      const providerPaymentId = generateMockPaymentId();
      let paymentId;

      if (initiatedPayment) {
        await connection.query(
          `UPDATE payments
           SET status = 'success',
               provider_payment_id = ?,
               failure_reason = NULL,
               paid_at = NOW()
           WHERE id = ? AND status = 'initiated'`,
          [providerPaymentId, initiatedPayment.id]
        );
        paymentId = initiatedPayment.id;
      } else {
        const [insertResult] = await connection.query(
          `INSERT INTO payments (order_id, provider, provider_payment_id, amount, status, paid_at)
           VALUES (?, 'mock', ?, ?, 'success', NOW())`,
          [order.id, providerPaymentId, order.total_amount]
        );
        paymentId = insertResult.insertId;
      }

      // Consume reservations permanently (do NOT deduct menu_items.stock_qty again)
      const [consumeResult] = await connection.query(
        `UPDATE inventory_reservations
         SET status = 'consumed'
         WHERE order_id = ? AND status = 'active'`,
        [order.id]
      );

      if (consumeResult.affectedRows !== reservations.length) {
        throw createHttpError(
          409,
          `Could not confirm reservations for order ${order.order_code}.`,
          { code: 'RESERVATION_CONFLICT' }
        );
      }

      await connection.query(
        `UPDATE orders
         SET status = 'paid',
             paid_at = NOW()
         WHERE id = ? AND status = 'pending_payment'`,
        [order.id]
      );

      const [[updatedOrder]] = await connection.query(
        `SELECT id, order_code, status, total_amount, paid_at
         FROM orders
         WHERE id = ?`,
        [order.id]
      );

      const [[updatedPayment]] = await connection.query(
        `SELECT id, order_id, provider, provider_payment_id, amount, status, failure_reason, paid_at
         FROM payments
         WHERE id = ?`,
        [paymentId]
      );

      await connection.commit();

      return {
        httpStatus: 200,
        idempotent: false,
        message: `Simulated payment succeeded for order ${updatedOrder.order_code}.`,
        order: {
          id: updatedOrder.id,
          orderCode: updatedOrder.order_code,
          status: updatedOrder.status,
          totalAmount: updatedOrder.total_amount,
          paidAt: updatedOrder.paid_at,
        },
        payment: {
          id: updatedPayment.id,
          orderId: updatedPayment.order_id,
          provider: updatedPayment.provider,
          providerPaymentId: updatedPayment.provider_payment_id,
          amount: updatedPayment.amount,
          status: updatedPayment.status,
          failureReason: updatedPayment.failure_reason,
          paidAt: updatedPayment.paid_at,
        },
      };
    }

    // Simulated failure: record failed payment, keep order pending_payment and reservations active until original expiry
    const reason =
      typeof failureReason === 'string' && failureReason.trim().length > 0
        ? failureReason.trim().slice(0, 255)
        : 'Simulated payment failure';

    let paymentId;
    if (initiatedPayment) {
      await connection.query(
        `UPDATE payments
         SET status = 'failed',
             failure_reason = ?
         WHERE id = ? AND status = 'initiated'`,
        [reason, initiatedPayment.id]
      );
      paymentId = initiatedPayment.id;
    } else {
      const [insertResult] = await connection.query(
        `INSERT INTO payments (order_id, provider, amount, status, failure_reason)
         VALUES (?, 'mock', ?, 'failed', ?)`,
        [order.id, order.total_amount, reason]
      );
      paymentId = insertResult.insertId;
    }

    const [[updatedPayment]] = await connection.query(
      `SELECT id, order_id, provider, provider_payment_id, amount, status, failure_reason, paid_at
       FROM payments
       WHERE id = ?`,
      [paymentId]
    );

    await connection.commit();

    return {
      httpStatus: 200,
      idempotent: false,
      message: `Simulated payment failed for order ${order.order_code}. Stock remains reserved until expiry so you can retry.`,
      order: {
        id: order.id,
        orderCode: order.order_code,
        status: order.status,
        totalAmount: order.total_amount,
        reservationExpiresAt: order.reservation_expires_at,
      },
      payment: {
        id: updatedPayment.id,
        orderId: updatedPayment.order_id,
        provider: updatedPayment.provider,
        providerPaymentId: updatedPayment.provider_payment_id,
        amount: updatedPayment.amount,
        status: updatedPayment.status,
        failureReason: updatedPayment.failure_reason,
        paidAt: updatedPayment.paid_at,
      },
    };
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error(
        'Payment rollback failed:',
        rollbackError.code || rollbackError.message
      );
    }
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  processMockPayment,
};
