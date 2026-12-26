const db = require('../../config/db');

async function cancelIfPending(id) {
  const [result] = await db.query(
    "UPDATE payments SET status = 'cancelled' WHERE id = ? AND status = 'pending'", [id]
  );
  return result.affectedRows === 1;
}

async function latestStatus(id) {
  const [rows] = await db.query(
    'SELECT status, paid_at, period_started_at, period_expires_at FROM payments WHERE id = ?', [id]
  );
  return rows[0];
}

async function recordMismatch(id, key, payload, executor = db) {
  // Gộp theo mã giao dịch: khách chuyển thiếu nhiều lần thì giữ đủ các lần để hoàn tiền.
  const [result] = await executor.query(
    `UPDATE payments SET raw_response = JSON_MERGE_PATCH(COALESCE(raw_response, JSON_OBJECT()), ?)
     WHERE id = ? AND status = 'pending'`,
    [JSON.stringify({ mismatched_transfers: { [key]: payload } }), id]
  );
  return result.affectedRows === 1;
}

async function recordCancelledTransfer(connection, id, key, transfer) {
  // Gộp theo mã giao dịch để giữ các lần chuyển khác và không nhân đôi khi SePay gửi lại.
  const [result] = await connection.query(
    `UPDATE payments SET raw_response = JSON_MERGE_PATCH(COALESCE(raw_response, JSON_OBJECT()), ?)
     WHERE id = ? AND status = 'cancelled'`,
    [JSON.stringify({ cancelled_transfers: { [key]: transfer } }), id]
  );
  if (!result.affectedRows) throw new Error('Không lưu được giao dịch cần đối soát.');
}

// Trả mọi đơn có mã nằm trong nội dung: nhiều hơn một thì không biết tiền trả cho đơn nào.
async function findWebhookPayments(content) {
  const [payments] = await db.query(
    `
    SELECT
      pay.*,
      pl.code AS plan_code,
      pl.name AS plan_name,
      pl.description AS plan_description,
      pl.price_vnd AS plan_price_vnd,
      pl.billing_cycle AS plan_billing_cycle,
      pl.person_limit AS plan_person_limit,
      pl.account_limit AS plan_account_limit
    FROM payments pay
    INNER JOIN plans pl ON pl.id = pay.plan_id
    WHERE ? LIKE CONCAT('%', pay.order_code, '%')
      AND pay.provider = 'sepay'
    ORDER BY pay.id DESC
    `,
    [content]
  );
  return payments;
}

// Giao dịch này còn dính tới đơn khác không: nội dung chứa mã của đơn khác, hoặc đã dùng để xác nhận đơn khác.
async function belongsToOtherPayment(connection, paymentId, transactionId, content) {
  const [rows] = await connection.query(
    `SELECT id FROM payments
     WHERE provider = 'sepay' AND id <> ?
       AND (provider_transaction_id = ? OR ? LIKE CONCAT('%', order_code, '%'))
     LIMIT 1`,
    [paymentId, transactionId, content]
  );
  return rows.length > 0;
}

async function findByOrderCode(orderCode) {
  const [rows] = await db.query(
    `
    SELECT
      pay.id,
      pay.clan_id,
      pay.plan_id,
      pl.code AS plan_code,
      pl.name AS plan_name,
      pl.description AS plan_description,
      pl.price_vnd AS plan_price_vnd,
      pl.billing_cycle AS plan_billing_cycle,
      pl.person_limit AS plan_person_limit,
      pl.account_limit AS plan_account_limit,
      pay.provider,
      pay.order_code,
      pay.amount_vnd,
      pay.unit_amount_vnd,
      pay.period_quantity,
      pay.period_unit,
      pay.period_months,
      pay.billing_cycle,
      pay.period_started_at,
      pay.period_expires_at,
      pay.plan_snapshot_json,
      pay.status,
      pay.paid_at,
      pay.created_at
    FROM payments pay
    LEFT JOIN plans pl ON pl.id = pay.plan_id
    WHERE pay.order_code = ?
    LIMIT 1
    `,
    [orderCode]
  );
  return rows;
}

async function saveSubscription(connection, payment, purchase, baseTime, canExtend) {
  await connection.query(
    `
    INSERT INTO subscriptions (clan_id, plan_id, status, started_at, expires_at)
    VALUES (
      ?,
      ?,
      'active',
      NOW(),
      CASE
        WHEN ? IS NULL THEN NULL
        ELSE DATE_ADD(?, INTERVAL ? MONTH)
      END
    )
    ON DUPLICATE KEY UPDATE
      plan_id = VALUES(plan_id),
      status = VALUES(status),
      started_at = IF(?, started_at, VALUES(started_at)),
      expires_at = VALUES(expires_at),
      cancelled_at = NULL
    `,
    [
      payment.clan_id,
      payment.plan_id,
      purchase.periodMonths,
      baseTime,
      purchase.periodMonths,
      canExtend ? 1 : 0,
    ]
  );
}

module.exports = {
  cancelIfPending, latestStatus, recordMismatch, recordCancelledTransfer,
  findWebhookPayments,
  belongsToOtherPayment, findByOrderCode, saveSubscription,
};
