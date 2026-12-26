const express = require('express');
const router = express.Router();

const billingController = require('./billing.controller');
const { verifyToken, checkRole } = require('../../middleware/authMiddleware');
const schemas = require('../../shared/validation/schemas');

router.get(
  '/plans',
  verifyToken,
  billingController.getPlans
);

router.get(
  '/clans/:clanId',
  verifyToken,
  checkRole(['admin', 'manager']),
  billingController.getClanBilling
);

router.get(
  '/clans/:clanId/payments',
  verifyToken,
  checkRole(['admin', 'manager']),
  billingController.getClanPayments
);


router.post(
  '/admin/plans',
  verifyToken,
  checkRole(['admin']),
  schemas.createPlan,
  billingController.createPlan
);

router.put(
  '/admin/plans/:planId',
  verifyToken,
  checkRole(['admin']),
  schemas.updatePlan,
  billingController.updatePlan
);

router.patch(
  '/admin/clans/:clanId/manual-upgrade',
  verifyToken,
  checkRole(['admin']),
  schemas.manualUpgradeClan,
  billingController.manualUpgradeClan
);

module.exports = router;