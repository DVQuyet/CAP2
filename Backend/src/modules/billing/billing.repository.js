const db = require('../../config/db');

const NO_TABLE_OR_COLUMN = new Set(['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR', 'ER_DUP_FIELDNAME']);

async function columnExists(connection, tableName, columnName) {
  const [rows] = await connection.query(
    `
    SELECT COLUMN_NAME
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = ?
      AND COLUMN_NAME = ?
    LIMIT 1
    `,
    [tableName, columnName]
  );

  return rows.length > 0;
}

async function addColumnIfMissing(connection, tableName, columnName, definition) {
  if (await columnExists(connection, tableName, columnName)) return;

  try {
    await connection.query(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
  } catch (error) {
    if (!NO_TABLE_OR_COLUMN.has(error.code)) throw error;
  }
}

async function ensurePaymentPurchaseColumns(connection = db) {
  await addColumnIfMissing(connection, 'payments', 'unit_amount_vnd', 'INT NULL AFTER amount_vnd');
  await addColumnIfMissing(connection, 'payments', 'period_quantity', 'INT NOT NULL DEFAULT 1 AFTER unit_amount_vnd');
  await addColumnIfMissing(connection, 'payments', 'period_unit', "ENUM('month','year','lifetime') NOT NULL DEFAULT 'month' AFTER period_quantity");
  await addColumnIfMissing(connection, 'payments', 'period_months', 'INT NULL AFTER period_unit');
  await addColumnIfMissing(connection, 'payments', 'billing_cycle', "VARCHAR(20) NULL AFTER period_months");
  await addColumnIfMissing(connection, 'payments', 'period_started_at', 'DATETIME NULL AFTER paid_at');
  await addColumnIfMissing(connection, 'payments', 'period_expires_at', 'DATETIME NULL AFTER period_started_at');
  await addColumnIfMissing(connection, 'payments', 'plan_snapshot_json', 'JSON NULL AFTER period_expires_at');
}

function getConnection() {
  return db.getConnection();
}

function countPeople(clanId, connection) {
  return connection.query(
    `
    SELECT COUNT(*) AS current_people
    FROM people
    WHERE clan_id = ?
    `,
    [clanId]
  );
}

function countAccounts(clanId, connection) {
  return connection.query(
    `
    SELECT COUNT(DISTINCT a.id) AS current_accounts
    FROM accounts a
    INNER JOIN people p ON p.id = a.person_id
    WHERE p.clan_id = ?
      AND a.status = 'active'
    `,
    [clanId]
  );
}

function findClanSubscription(clanId, connection) {
  return connection.query(
    `
    SELECT 
      s.id AS subscription_id,
      s.clan_id,
      s.status,
      s.started_at,
      s.expires_at,
      p.id AS plan_id,
      p.code AS plan_code,
      p.name AS plan_name,
      p.price_vnd,
      p.billing_cycle,
      p.person_limit,
      p.account_limit
    FROM subscriptions s
    JOIN plans p ON p.id = s.plan_id
    WHERE s.clan_id = ?
    LIMIT 1
    `,
    [clanId]
  );
}

function findFreePlan(connection) {
  return connection.query(
    `
    SELECT id
    FROM plans
    WHERE UPPER(code) = 'FREE'
      AND is_active = 1
    LIMIT 1
    `
  );
}

function insertFreeSubscription(normalizedClanId, planId, connection) {
  return connection.query(
    `
    INSERT IGNORE INTO subscriptions (clan_id, plan_id, status, started_at, expires_at, cancelled_at)
    VALUES (?, ?, 'free', NOW(), NULL, NULL)
    `,
    [normalizedClanId, planId]
  );
}

function listPlans(isAdmin) {
  return db.query(
    `
      SELECT 
        id,
        code,
        name,
        description,
        price_vnd,
        billing_cycle,
        person_limit,
        account_limit,
        is_active
      FROM plans
      ${isAdmin ? '' : 'WHERE is_active = 1'}
      ORDER BY is_active DESC, price_vnd ASC, id ASC
      `
  );
}

function insertPlan(payload) {
  return db.query(
    `
      INSERT INTO plans
        (code, name, description, price_vnd, billing_cycle, person_limit, account_limit, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
    [
      payload.code,
      payload.name,
      payload.description,
      payload.price_vnd,
      payload.billing_cycle,
      payload.person_limit,
      payload.account_limit,
      payload.is_active,
    ]
  );
}

function findPlanById(planId) {
  return db.query('SELECT * FROM plans WHERE id = ? LIMIT 1', [planId]);
}

function updatePlan(planId, keys, payload) {
  const assignments = keys.map((key) => `${key} = ?`).join(', ');
  return db.query(`UPDATE plans SET ${assignments} WHERE id = ?`, [...keys.map((key) => payload[key]), planId]);
}

function cancelExpiredPayments(clanId) {
  return db.query(
    `
      UPDATE payments
      SET status = 'cancelled'
      WHERE clan_id = ?
        AND status = 'pending'
        AND created_at < DATE_SUB(NOW(), INTERVAL 24 HOUR)
      `,
    [clanId]
  );
}

function listClanPayments(clanId) {
  return db.query(
    `
  SELECT
    pay.id,
    pay.clan_id,
    pay.plan_id,
    pl.code AS plan_code,
    pl.name AS plan_name,
    pay.payer_account_id,
    payer.email AS payer_email,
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
    pay.created_at,
    pay.updated_at
  FROM payments pay
  LEFT JOIN plans pl ON pl.id = pay.plan_id
  LEFT JOIN accounts payer ON payer.id = pay.payer_account_id
  WHERE pay.clan_id = ?
  ORDER BY COALESCE(pay.paid_at, pay.created_at) DESC, pay.id DESC
  `,
    [clanId]
  );
}

function findActivePlan(connection, planCode) {
  return connection.query(
    `
      SELECT *
      FROM plans
      WHERE code = ?
        AND is_active = 1
      LIMIT 1
      `,
    [planCode]
  );
}

function upsertSubscription(connection, clanId, plan, purchase) {
  return connection.query(
    `
      INSERT INTO subscriptions (clan_id, plan_id, status, started_at, expires_at)
      VALUES (
        ?,
        ?,
        ?,
        NOW(),
        CASE
          WHEN ? = 'free' THEN NULL
          WHEN ? IS NULL THEN NULL
          ELSE DATE_ADD(NOW(), INTERVAL ? MONTH)
        END
      )
      ON DUPLICATE KEY UPDATE
        plan_id = VALUES(plan_id),
        status = VALUES(status),
        started_at = VALUES(started_at),
        expires_at = VALUES(expires_at),
        cancelled_at = NULL
      `,
    [
      clanId,
      plan.id,
      plan.billing_cycle === 'free' ? 'free' : 'active',
      plan.billing_cycle,
      purchase.periodMonths,
      purchase.periodMonths,
    ]
  );
}

function insertManualPayment(connection, clanId, plan, purchase, user) {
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
        period_started_at,
        period_expires_at,
        plan_snapshot_json,
        status,
        paid_at,
        raw_response
      )
      VALUES (
        ?, ?, ?, 'manual', ?, ?,
        ?, ?, ?, ?, ?, NOW(),
        CASE
          WHEN ? IS NULL THEN NULL
          ELSE DATE_ADD(NOW(), INTERVAL ? MONTH)
        END,
        ?, 'paid', NOW(), ?
      )
      `,
    [
      clanId,
      plan.id,
      user?.id || user?.account_id || null,
      `MANUAL_${clanId}_${Date.now()}`,
      purchase.totalAmountVnd,
      purchase.unitAmountVnd,
      purchase.periodQuantity,
      purchase.periodUnit,
      purchase.periodMonths,
      purchase.billingCycle,
      purchase.periodMonths,
      purchase.periodMonths,
      JSON.stringify(purchase.planSnapshot),
      JSON.stringify({
        type: 'manual_upgrade',
        admin_id: user?.id || user?.account_id || null,
        plan_code: plan.code,
        purchase,
      }),
    ]
  );
}

module.exports = {
  ensurePaymentPurchaseColumns,
  getConnection,
  countPeople,
  countAccounts,
  findClanSubscription,
  findFreePlan,
  insertFreeSubscription,
  listPlans,
  insertPlan,
  findPlanById,
  updatePlan,
  cancelExpiredPayments,
  listClanPayments,
  findActivePlan,
  upsertSubscription,
  insertManualPayment,
};
