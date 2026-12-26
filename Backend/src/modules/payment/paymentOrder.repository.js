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

// Mỗi lúc chỉ một yêu cầu tạo đơn cho cùng dòng họ: khóa dòng clans vì khi chưa có đơn thì không có dòng payments để khóa.
async function withClanLock(clanId, run) {
  const connection = await db.getConnection();
  try {
    // TiDB đọc theo ảnh chụp lúc BEGIN; READ COMMITTED để sau khi chờ khóa thấy đơn vừa được tạo.
    await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await connection.beginTransaction();
    const [clans] = await connection.query('SELECT id FROM clans WHERE id = ? FOR UPDATE', [clanId]);
    const result = await run(connection, clans[0]);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

function findPendingPayments(connection, clanId) {
  return connection.query(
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

function findPaymentPlans(connection, planCode) {
  return connection.query(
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

function insertPayment(connection, clanId, plan, payerAccountId, orderCode, purchase) {
  return connection.query(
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

function updatePaidPayment(connection, payment, purchase, baseTime, source, rawPayload, transactionId) {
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
          provider_transaction_id = ?,
          raw_response = JSON_MERGE_PATCH(COALESCE(raw_response, JSON_OBJECT()), ?)
      WHERE id = ?
      `,
    [
      purchase.periodMonths,
      baseTime,
      purchase.periodMonths,
      transactionId,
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
  withClanLock,
  findPendingPayments,
  findPaymentPlans,
  insertPayment,
  findPaymentForCancellation,
  lockPayment,
  lockSubscription,
  updatePaidPayment,
};
