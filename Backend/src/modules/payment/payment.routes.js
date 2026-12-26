const express = require('express');
const router = express.Router();

const paymentController = require('./payment.controller');
const { verifyToken, checkRole } = require('../../middleware/authMiddleware');
const { paymentCreateRateLimit, paymentWebhookRateLimit } = require('../../middleware/authRateLimit');

router.post(
  '/sepay/create',
  verifyToken,
  checkRole(['manager', 'admin']),
  paymentCreateRateLimit,
  paymentController.createSepayPayment
);

router.post(
  '/sepay/webhook',
  paymentWebhookRateLimit,
  paymentController.handleSepayWebhook
);

router.get(
  '/status/:orderCode',
  verifyToken,
  checkRole(['manager', 'admin']),
  paymentController.getPaymentStatus
);

router.patch(
  '/:paymentId/cancel',
  verifyToken,
  checkRole(['manager', 'admin']),
  paymentController.cancelPendingPayment
);

module.exports = router;