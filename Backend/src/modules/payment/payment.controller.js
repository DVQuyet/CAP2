const crypto = require('crypto');
const db = require('../../config/db');
const { ensurePaymentPurchaseColumns, normalizePurchaseQuantity, buildPurchaseSummary } = require('../billing/billing.service');
const { getManagerClanId } = require('../manager/managerClan.service');
const { isAdmin, isManager } = require('../../config/permissions');
const paymentsRepo = require('./payment.repository');
const PAYMENT_PREFIX = 'DH';

function buildOrderCode(clanId) {
  return `${PAYMENT_PREFIX}${clanId}${Date.now()}`;
}

function normalizeAmount(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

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

function isPaymentOlderThan24Hours(payment) {
  if (!payment?.created_at) {
    return false;
  }

  const createdAt = new Date(payment.created_at).getTime();

  if (Number.isNaN(createdAt)) {
    return false;
  }

  return Date.now() - createdAt > 24 * 60 * 60 * 1000;
}

async function refreshExpiredPayment(payment) {
  if (payment.status !== 'pending' || !isPaymentOlderThan24Hours(payment)) return payment;
  if (await paymentsRepo.cancelIfPending(payment.id)) return { ...payment, status: 'cancelled' };
  const current = await paymentsRepo.latestStatus(payment.id);
  return current ? { ...payment, ...current } : null;
}

function isValidWebhookSecret(configuredSecret, receivedSecret) {
  if (!configuredSecret || !receivedSecret) return false;
  const expected = Buffer.from(String(configuredSecret));
  const received = Buffer.from(String(receivedSecret));
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

// Manager chỉ được thao tác với payment của dòng họ mình; admin được thao tác tất cả.
async function canAccessPaymentClan(req, paymentClanId) {
  if (isAdmin(req.user)) return true;
  const managerClanId = await getManagerClanId(req.user?.id);
  return managerClanId != null && Number(managerClanId) === Number(paymentClanId);
}

function getSepayQrUrl({ amount, orderCode }) {
  const bankBin = process.env.SEPAY_BANK_BIN;
  const bankAccount = process.env.SEPAY_BANK_ACCOUNT;
  const accountName = process.env.SEPAY_ACCOUNT_NAME || '';
  const template = process.env.SEPAY_QR_TEMPLATE || 'compact2';

  if (!bankBin || !bankAccount) {
    return null;
  }

  const params = new URLSearchParams({
    amount: String(amount),
    addInfo: orderCode,
    accountName,
  });

  return `https://img.vietqr.io/image/${bankBin}-${bankAccount}-${template}.png?${params.toString()}`;
}

function extractSepayContent(payload = {}) {
  return String(
    payload.content ||
      payload.description ||
      payload.transferContent ||
      payload.transaction_content ||
      payload.reference ||
      ''
  );
}

function extractSepayAmount(payload = {}) {
  return normalizeAmount(
    payload.transferAmount ||
      payload.amount ||
      payload.money ||
      payload.creditAmount ||
      payload.transaction_amount ||
      0
  );
}

function getWebhookSecret(req, payload = {}) {
  const authorization = String(req.headers['authorization'] || '').trim();

  if (/^Bearer\s+/i.test(authorization)) {
    return authorization.replace(/^Bearer\s+/i, '').trim();
  }

  if (/^Apikey\s+/i.test(authorization)) {
    return authorization.replace(/^Apikey\s+/i, '').trim();
  }

  return String(
    req.headers['x-sepay-secret'] ||
      authorization ||
      payload.secret ||
      payload.apiKey ||
      ''
  ).trim();
}

function getSepayApiToken() {
  return (
    process.env.SEPAY_API_TOKEN ||
    process.env.SEPAY_USER_API_TOKEN ||
    process.env.SEPAY_BEARER_TOKEN ||
    ''
  ).trim();
}

function getPaymentPlanSnapshot(payment = {}) {
  if (payment.plan_snapshot_json && typeof payment.plan_snapshot_json === 'object') {
    return payment.plan_snapshot_json;
  }

  if (typeof payment.plan_snapshot_json === 'string') {
    try {
      return JSON.parse(payment.plan_snapshot_json);
    } catch (_) {
      // Fall through to the current plan columns.
    }
  }

  return {
    id: payment.plan_id,
    code: payment.plan_code,
    name: payment.plan_name,
    description: payment.plan_description || null,
    price_vnd: Number(payment.plan_price_vnd || payment.unit_amount_vnd || payment.amount_vnd || 0),
    billing_cycle: payment.plan_billing_cycle || payment.billing_cycle || 'monthly',
    person_limit: Number(payment.plan_person_limit || 0),
    account_limit: Number(payment.plan_account_limit || 0),
  };
}

function buildPurchaseFromPayment(payment = {}) {
  const billingCycle = payment.billing_cycle || payment.plan_billing_cycle || 'monthly';
  return {
    planSnapshot: getPaymentPlanSnapshot(payment),
    billingCycle,
    periodQuantity: Number(payment.period_quantity || 1),
    periodUnit: payment.period_unit || (billingCycle === 'yearly' ? 'year' : 'month'),
    periodMonths:
      payment.period_months === null || payment.period_months === undefined
        ? (billingCycle === 'yearly' ? 12 : 1)
        : Number(payment.period_months),
    unitAmountVnd: Number(payment.unit_amount_vnd || payment.plan_price_vnd || payment.amount_vnd || 0),
    totalAmountVnd: Number(payment.amount_vnd || 0),
  };
}

function normalizeTransactionContent(transaction = {}) {
  return String(
    transaction.transaction_content ||
      transaction.content ||
      transaction.description ||
      transaction.reference_number ||
      transaction.referenceCode ||
      transaction.code ||
      ''
  );
}

function getTransactionAmountIn(transaction = {}) {
  return normalizeAmount(
    transaction.amount_in ||
      transaction.transferAmount ||
      transaction.amount ||
      transaction.creditAmount ||
      0
  );
}

function transactionMatchesPayment(transaction = {}, payment = {}) {
  const orderCode = String(payment.order_code || '').trim();
  const content = normalizeTransactionContent(transaction);
  const reference = String(transaction.reference_number || transaction.referenceCode || '').trim();
  const code = String(transaction.code || '').trim();
  const transferType = String(transaction.transfer_type || transaction.transferType || 'in').toLowerCase();

  return (
    orderCode &&
    (content.includes(orderCode) || reference.includes(orderCode) || code.includes(orderCode)) &&
    transferType !== 'out' &&
    getTransactionAmountIn(transaction) === Number(payment.amount_vnd || 0)
  );
}

async function fetchSepayTransactionForPayment(payment = {}) {
  const apiToken = getSepayApiToken();

  if (!apiToken) {
    return {
      checked: false,
      reason: 'missing_api_token',
    };
  }

  if (typeof fetch !== 'function') {
    return {
      checked: false,
      reason: 'fetch_unavailable',
    };
  }

  const url = new URL('https://userapi.sepay.vn/v2/transactions');
  url.searchParams.set('q', payment.order_code);
  url.searchParams.set('transfer_type', 'in');
  url.searchParams.set('amount_in_min', String(payment.amount_vnd || 0));
  url.searchParams.set('amount_in_max', String(payment.amount_vnd || 0));
  url.searchParams.set('per_page', '20');

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${apiToken}`,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    return {
      checked: true,
      reason: 'api_error',
      status: response.status,
      data,
    };
  }

  const transactions = Array.isArray(data.data)
    ? data.data
    : Array.isArray(data.transactions)
      ? data.transactions
      : [];
  const matchedTransaction = transactions.find((transaction) => transactionMatchesPayment(transaction, payment));

  return {
    checked: true,
    transaction: matchedTransaction || null,
    transaction_count: transactions.length,
  };
}

async function recordLateTransfer(connection, payment, payload) {
  const transfer = {
    id: payload.id,
    reference: payload.referenceCode || payload.reference_number || payload.reference,
    amount: extractSepayAmount(payload) || getTransactionAmountIn(payload),
    content: extractSepayContent(payload) || normalizeTransactionContent(payload),
    transactionDate: payload.transactionDate || payload.transaction_date,
    transferType: payload.transferType || payload.transfer_type,
    gateway: payload.gateway,
  };
  const key = transfer.id || transfer.reference ||
    crypto.createHash('sha256').update(JSON.stringify(transfer)).digest('hex');
  await paymentsRepo.recordCancelledTransfer(connection, payment.id, String(key), transfer);
}

function acknowledgeLateTransfer(res) {
  return res.json({ success: true, message: 'Đã ghi nhận giao dịch của đơn đã hủy để đối soát.' });
}

async function markPaymentAsPaid(payment = {}, rawPayload = {}, source = 'sepay_webhook_paid') {
  const purchase = buildPurchaseFromPayment(payment);
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    // Khóa dòng thanh toán và chỉ ghi nhận một lần: webhook gửi trùng không được cộng hạn lần nữa.
    const [lockedRows] = await connection.query(
      'SELECT status FROM payments WHERE id = ? FOR UPDATE',
      [payment.id]
    );
    if (!lockedRows.length || lockedRows[0].status === 'paid') {
      await connection.rollback();
      return purchase;
    }

    if (lockedRows[0].status === 'cancelled') {
      await recordLateTransfer(connection, payment, rawPayload);
      await connection.commit();
      return null;
    }

    // Mua tiếp cùng gói khi gói còn hạn thì cộng dồn vào hạn hiện tại thay vì tính lại từ bây giờ.
    const [subRows] = await connection.query(
      'SELECT plan_id, status, expires_at FROM subscriptions WHERE clan_id = ? LIMIT 1 FOR UPDATE',
      [payment.clan_id]
    );
    const currentSub = subRows[0];
    const currentExpiry = currentSub?.expires_at ? new Date(currentSub.expires_at) : null;
    const canExtend =
      purchase.periodMonths != null &&
      currentSub &&
      currentSub.status === 'active' &&
      Number(currentSub.plan_id) === Number(payment.plan_id) &&
      currentExpiry &&
      currentExpiry.getTime() > Date.now();
    const baseTime = canExtend ? currentExpiry : new Date();

    await connection.query(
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

    await paymentsRepo.saveSubscription(connection, payment, purchase, baseTime, canExtend);

    await connection.commit();
    return purchase;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function createSepayPayment(req, res) {
  try {
    await ensurePaymentPurchaseColumns();
    await cancelExpiredPendingPayments();
    const body = req.body || {};
    const planCode = String(body.plan_code || body.planCode || '').trim().toUpperCase();

    if (!planCode || planCode === 'FREE') {
      return res.status(400).json({
        success: false,
        message: 'Gói thanh toán không hợp lệ.',
      });
    }

    let clanId = Number(body.clan_id);

    if (isManager(req.user)) {
      clanId = await getManagerClanId(req.user.id);
    }

    if (!Number.isFinite(clanId) || clanId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Không xác định được dòng họ cần nâng cấp.',
      });
    }
    
    const [pendingPayments] = await db.query(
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

if (pendingPayments.length) {
  return res.status(400).json({
    success: false,
    message:
      'Bạn đang có giao dịch chờ thanh toán. Vui lòng thanh toán hoặc hủy giao dịch đó trước khi tạo giao dịch mới.',
    payment: pendingPayments[0],
  });
}

    const [plans] = await db.query(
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

    if (!plans.length) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy gói thanh toán.',
      });
    }

    const plan = plans[0];
    const purchase = buildPurchaseSummary(plan, normalizePurchaseQuantity(body, plan));
    const orderCode = buildOrderCode(clanId);

    await db.query(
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
        req.user.id,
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

    const qrUrl = getSepayQrUrl({
      amount: purchase.totalAmountVnd,
      orderCode,
    });

    return res.json({
      success: true,
      provider: 'sepay',
      order_code: orderCode,
      amount_vnd: purchase.totalAmountVnd,
      unit_amount_vnd: purchase.unitAmountVnd,
      period_quantity: purchase.periodQuantity,
      period_unit: purchase.periodUnit,
      period_months: purchase.periodMonths,
      billing_cycle: purchase.billingCycle,
      plan_snapshot: purchase.planSnapshot,
      transfer_content: orderCode,
      qr_url: qrUrl,
      bank_bin: process.env.SEPAY_BANK_BIN || null,
      bank_account: process.env.SEPAY_BANK_ACCOUNT || null,
      account_name: process.env.SEPAY_ACCOUNT_NAME || null,
      message: 'Tạo thanh toán SePay thành công.',
    });
  } catch (error) {
    console.error('createSepayPayment error:', error);

    return res.status(500).json({
      success: false,
      message: 'Không tạo được thanh toán SePay.',
    });
  }
}

async function handleSepayWebhook(req, res) {
  const payload = req.body || {};

  try {
    await ensurePaymentPurchaseColumns();
    await cancelExpiredPendingPayments();
    const configuredSecret = process.env.SEPAY_WEBHOOK_SECRET;
    const receivedSecret = getWebhookSecret(req, payload);

    // Bắt buộc có secret: thiếu cấu hình hoặc request không gửi secret đều bị từ chối.
    if (!isValidWebhookSecret(configuredSecret, receivedSecret)) {
      return res.status(401).json({
        success: false,
        message: 'Invalid webhook secret',
      });
    }

    const content = extractSepayContent(payload);
    const amount = extractSepayAmount(payload);

    if (!content || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Webhook thiếu nội dung hoặc số tiền.',
      });
    }

    const payments = await paymentsRepo.findWebhookPayments(content);
    if (!payments.length) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy payment khớp nội dung chuyển khoản.',
      });
    }

    const payment = await refreshExpiredPayment(payments[0]);
    if (!payment) return res.status(404).json({ success: false, message: 'Không tìm thấy payment.' });
    if (payment.status === 'paid') {
      return res.json({ success: true, message: 'Payment đã được xác nhận trước đó.' });
    }
    if (payment.status === 'cancelled') {
      await recordLateTransfer(db, payment, payload);
      return acknowledgeLateTransfer(res);
    }
    if (Number(payment.amount_vnd) !== Number(amount)) {
      const saved = await paymentsRepo.recordMismatch(payment.id, payload);
      if (!saved && (await paymentsRepo.latestStatus(payment.id))?.status === 'cancelled') {
        await recordLateTransfer(db, payment, payload);
        return acknowledgeLateTransfer(res);
      }
      return res.status(400).json({
        success: false,
        message: 'Số tiền chuyển khoản không khớp payment.',
      });
    }

    const purchase = await markPaymentAsPaid(payment, payload, 'sepay_webhook_paid');
    if (!purchase) return acknowledgeLateTransfer(res);

    return res.json({
      success: true,
      message: 'Xác nhận thanh toán SePay thành công.',
      purchase: {
        plan: purchase.planSnapshot,
        period_quantity: purchase.periodQuantity,
        period_unit: purchase.periodUnit,
        period_months: purchase.periodMonths,
        amount_vnd: purchase.totalAmountVnd,
      },
    });
  } catch (error) {
    console.error('handleSepayWebhook error:', error);

    return res.status(500).json({
      success: false,
      message: 'Lỗi xử lý webhook SePay.',
    });
  }
}

async function getPaymentStatus(req, res) {
  try {
    await ensurePaymentPurchaseColumns();
    await cancelExpiredPendingPayments();
    const orderCode = String(req.params.orderCode || '').trim();

    if (!orderCode) {
      return res.status(400).json({
        success: false,
        message: 'Thiếu orderCode.',
      });
    }

    const rows = await paymentsRepo.findByOrderCode(orderCode);
    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy payment.',
      });
    }

    if (!(await canAccessPaymentClan(req, rows[0].clan_id))) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền với giao dịch này.',
      });
    }

    const payment = await refreshExpiredPayment(rows[0]);
    if (!payment) return res.status(404).json({ success: false, message: 'Không tìm thấy payment.' });

    if (payment.status === 'pending' && String(payment.provider || '').toLowerCase() === 'sepay') {
      const reconciliation = await fetchSepayTransactionForPayment(payment);

      if (reconciliation.transaction) {
        const purchase = await markPaymentAsPaid(payment, reconciliation.transaction, 'sepay_reconciliation_paid');
        payment.status = purchase ? 'paid' : 'cancelled';
        if (purchase) payment.paid_at = new Date();
        payment.reconciliation = {
          checked: true,
          matched: true,
          transaction_id: reconciliation.transaction.id || null,
        };
      } else {
        payment.reconciliation = {
          checked: reconciliation.checked,
          matched: false,
          reason: reconciliation.reason || null,
          status: reconciliation.status || null,
          transaction_count: reconciliation.transaction_count || 0,
        };
      }
    }

    return res.json({
      success: true,
      payment,
    });
  } catch (error) {
    console.error('getPaymentStatus error:', error);

    return res.status(500).json({
      success: false,
      message: 'Không lấy được trạng thái thanh toán.',
    });
  }
}

async function cancelPendingPayment(req, res) {
  try {
    await ensurePaymentPurchaseColumns();
    await cancelExpiredPendingPayments();
    const { paymentId } = req.params;

    const [rows] = await db.query(
      `
      SELECT id, clan_id, status, created_at
      FROM payments
      WHERE id = ?
      LIMIT 1
      `,
      [paymentId]
    );

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy giao dịch.',
      });
    }

    const payment = rows[0];

    if (!(await canAccessPaymentClan(req, payment.clan_id))) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền với giao dịch này.',
      });
    }
    const cancelled = payment.status === 'pending' && await paymentsRepo.cancelIfPending(payment.id);
    if (!cancelled || isPaymentOlderThan24Hours(payment)) {
      return res.status(400).json({
        success: false,
        message: 'Chỉ có thể hủy giao dịch đang chờ thanh toán.',
      });
    }

    return res.json({
      success: true,
      message: 'Đã hủy giao dịch chờ thanh toán.',
    });
  } catch (error) {
    console.error('cancelPendingPayment error:', error);

    return res.status(500).json({
      success: false,
      message: 'Không thể hủy giao dịch.',
    });
  }
}

module.exports = {
  createSepayPayment,
  handleSepayWebhook,
  getPaymentStatus,
  cancelPendingPayment,
  markPaymentAsPaid,
};
