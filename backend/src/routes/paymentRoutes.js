const express = require('express');
const { processMockPayment } = require('../services/paymentService');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

// POST /api/payments/mock
// Processes a simulated payment ('success' or 'failed') for the logged-in student's own order
router.post('/mock', authenticate, authorize('student'), async (req, res) => {
  const orderId = Number(req.body?.orderId);
  const outcome =
    typeof req.body?.outcome === 'string'
      ? req.body.outcome.trim().toLowerCase()
      : '';
  const failureReason = req.body?.failureReason;

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({
      status: 'error',
      message: 'Please provide a valid positive integer orderId.',
    });
  }

  if (outcome !== 'success' && outcome !== 'failed') {
    return res.status(400).json({
      status: 'error',
      message: 'outcome must be either "success" or "failed".',
    });
  }

  try {
    const result = await processMockPayment({
      orderId,
      outcome,
      failureReason,
      requesterUserId: req.user.id,
    });
    return res.status(result.httpStatus).json({
      status: 'ok',
      idempotent: result.idempotent,
      message: result.message,
      order: result.order,
      payment: result.payment,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        status: 'error',
        code: error.code,
        message: error.message,
      });
    }

    console.error('Mock payment failed:', error.code || error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to process simulated payment.',
    });
  }
});

module.exports = router;
