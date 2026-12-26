const express = require('express');
const router = express.Router();

const paymentController = require('./payment.controller');
const { verifyToken, checkRole } = require('../../middleware/authMiddleware');
const schemas = require('../../shared/validation/schemas');
const { paymentCreateRateLimit, paymentWebhookRateLimit } = require('../../middleware/authRateLimit');

router.post(
  '/sepay/create',
  verifyToken,
  checkRole(['manager', 'admin']),
  paymentCreateRateLimit,
  schemas.createSepayPayment,
  paymentController.createSepayPayment
);

router.post(
  '/sepay/webhook',
  paymentWebhookRateLimit,
  schemas.sepayWebhook,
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
  schemas.cancelPayment,
  paymentController.cancelPendingPayment
);

module.exports = router;