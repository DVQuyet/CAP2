const db = require('../../config/db');

async function cancelExpiredPendingPayments() {
  await db.query(
    `
    UPDATE payments
    SET status = 'cancelled'
    WHERE status = 'pending'
      AND created_at < DATE_SUB(NOW(), INTERVAL 24 HOUR)
    `
  );
}

function findPendingPayments(clanId) {
  return db.query(
    `
  SELECT id, order_code, status, created_at
  FROM payments
  WHERE clan_id = ?
    AND status = 'pending'
    AND created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
  ORDER BY created_at DESC
  LIMIT 1
  `,
    [clanId]
  );
}

function findPaymentPlans(planCode) {
  return db.query(
    `
      SELECT *
      FROM plans
      WHERE code = ?
        AND is_active = 1
        AND price_vnd > 0
      LIMIT 1
      `,
    [planCode]
  );
}

function insertPayment(clanId, plan, payerAccountId, orderCode, purchase) {
  return db.query(
    `
      INSERT INTO payments
      (
        clan_id,
        plan_id,
        payer_account_id,
        provider,
        order_code,
        amount_vnd,
        unit_amount_vnd,
        period_quantity,
        period_unit,
        period_months,
        billing_cycle,
        plan_snapshot_json,
        status,
        raw_response
      )
      VALUES (?, ?, ?, 'sepay', ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
      `,
    [
      clanId,
      plan.id,
      payerAccountId,
      orderCode,
      purchase.totalAmountVnd,
      purchase.unitAmountVnd,
      purchase.periodQuantity,
      purchase.periodUnit,
      purchase.periodMonths,
      purchase.billingCycle,
      JSON.stringify(purchase.planSnapshot),
      JSON.stringify({
        type: 'sepay_create',
        plan_code: plan.code,
        purchase,
      }),
    ]
  );
}

function findPaymentForCancellation(paymentId) {
  return db.query(
    `
      SELECT id, clan_id, status, created_at
      FROM payments
      WHERE id = ?
      LIMIT 1
      `,
    [paymentId]
  );
}

function lockPayment(connection, paymentId) {
  return connection.query(
    'SELECT status FROM payments WHERE id = ? FOR UPDATE',
    [paymentId]
  );
}

function lockSubscription(connection, clanId) {
  return connection.query(
    'SELECT plan_id, status, expires_at FROM subscriptions WHERE clan_id = ? LIMIT 1 FOR UPDATE',
    [clanId]
  );
}

function updatePaidPayment(connection, payment, purchase, baseTime, source, rawPayload) {
  return connection.query(
    `
      UPDATE payments
      SET status = 'paid',
          paid_at = NOW(),
          period_started_at = NOW(),
          period_expires_at = CASE
            WHEN ? IS NULL THEN NULL
            ELSE DATE_ADD(?, INTERVAL ? MONTH)
          END,
          raw_response = ?
      WHERE id = ?
      `,
    [
      purchase.periodMonths,
      baseTime,
      purchase.periodMonths,
      JSON.stringify({
        type: source,
        sepay_payload: rawPayload,
        purchase,
      }),
      payment.id,
    ]
  );
}

module.exports = {
  cancelExpiredPendingPayments,
  findPendingPayments,
  findPaymentPlans,
  insertPayment,
  findPaymentForCancellation,
  lockPayment,
  lockSubscription,
  updatePaidPayment,
};
