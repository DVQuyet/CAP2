const db = require('../../config/db');
const { ensurePaymentPurchaseColumns, normalizePurchaseQuantity, buildPurchaseSummary } = require('../billing/billing.service');
const { getManagerClanId } = require('../manager/managerClan.service');
const { isAdmin, isManager } = require('../../config/permissions');
const paymentsRepo = require('./payment.repository');
const ordersRepo = require('./paymentOrder.repository');
const { markPaymentAsPaid, recordLateTransfer, recordMismatchedTransfer } = require('./paymentSettlement.service');
const {
  isValidWebhookSecret,
  getSepayQrUrl,
  extractSepayContent,
  extractSepayAmount,
  getTransferType,
  getWebhookSecret,
  removeSecretFields,
  fetchSepayTransactionForPayment,
} = require('./sepay.service');

const PAYMENT_PREFIX = 'DH';

function buildOrderCode(clanId) {
  return `${PAYMENT_PREFIX}${clanId}${Date.now()}`;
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

// Manager chỉ được thao tác với payment của dòng họ mình; admin được thao tác tất cả.
async function canAccessPaymentClan(user, paymentClanId) {
  if (isAdmin(user)) return true;
  const managerClanId = await getManagerClanId(user?.id);
  return managerClanId != null && Number(managerClanId) === Number(paymentClanId);
}

function acknowledgeLateTransfer() {
  return { body: { success: true, message: 'Đã ghi nhận giao dịch của đơn đã hủy để đối soát.' } };
}

function paymentNotFound() {
  return { status: 404, body: { success: false, message: 'Không tìm thấy payment.' } };
}

async function createSepayPayment(user, input) {
  await ensurePaymentPurchaseColumns();
  await ordersRepo.cancelExpiredPendingPayments();
  const body = input || {};
  const planCode = String(body.plan_code || body.planCode || '').trim().toUpperCase();

  if (!planCode || planCode === 'FREE') {
    return {
      status: 400,
      body: {
        success: false,
        message: 'Gói thanh toán không hợp lệ.',
      },
    };
  }

  let clanId = Number(body.clan_id);

  if (isManager(user)) {
    clanId = await getManagerClanId(user.id);
  }

  if (!Number.isFinite(clanId) || clanId <= 0) {
    return {
      status: 400,
      body: {
        success: false,
        message: 'Không xác định được dòng họ cần nâng cấp.',
      },
    };
  }

  return ordersRepo.withClanLock(clanId, (connection, clan) => (
    clan
      ? createPendingOrder(connection, { user, body, clanId, planCode })
      : { status: 404, body: { success: false, message: 'Không tìm thấy dòng họ.' } }
  ));
}

async function createPendingOrder(connection, { user, body, clanId, planCode }) {
  const [pendingPayments] = await ordersRepo.findPendingPayments(connection, clanId);

  if (pendingPayments.length) {
    return {
      status: 400,
      body: {
        success: false,
        message:
          'Bạn đang có giao dịch chờ thanh toán. Vui lòng thanh toán hoặc hủy giao dịch đó trước khi tạo giao dịch mới.',
        payment: pendingPayments[0],
      },
    };
  }

  const [plans] = await ordersRepo.findPaymentPlans(connection, planCode);

  if (!plans.length) {
    return {
      status: 404,
      body: {
        success: false,
        message: 'Không tìm thấy gói thanh toán.',
      },
    };
  }

  const plan = plans[0];
  const purchase = buildPurchaseSummary(plan, normalizePurchaseQuantity(body, plan));
  const orderCode = buildOrderCode(clanId);

  await ordersRepo.insertPayment(connection, clanId, plan, user.id, orderCode, purchase);

  return createdPaymentResult(purchase, orderCode);
}

function createdPaymentResult(purchase, orderCode) {
  const qrUrl = getSepayQrUrl({
    amount: purchase.totalAmountVnd,
    orderCode,
  });

  return {
    body: {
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
    },
  };
}

async function handleSepayWebhook(headers, rawPayload) {
  const configuredSecret = process.env.SEPAY_WEBHOOK_SECRET;
  const receivedSecret = getWebhookSecret(headers, rawPayload);

  // Bắt buộc có secret: thiếu cấu hình hoặc request không gửi secret đều bị từ chối.
  if (!isValidWebhookSecret(configuredSecret, receivedSecret)) {
    return {
      status: 401,
      body: {
        success: false,
        message: 'Invalid webhook secret',
      },
    };
  }

  // Từ đây chỉ dùng bản đã bỏ khóa bí mật: nội dung này được lưu vào raw_response.
  const payload = removeSecretFields(rawPayload);

  // Chỉ tiền vào mới xác nhận đơn. Tiền ra trả 200 để SePay không gửi lại.
  const transferType = getTransferType(payload);
  if (transferType === 'out') {
    return { body: { success: true, message: 'Đã bỏ qua giao dịch tiền ra.' } };
  }
  if (transferType !== 'in') {
    return { status: 400, body: { success: false, message: 'Loại giao dịch của webhook không hợp lệ.' } };
  }

  await ensurePaymentPurchaseColumns();
  await ordersRepo.cancelExpiredPendingPayments();
  const content = extractSepayContent(payload);
  const amount = extractSepayAmount(payload);

  if (!content || amount <= 0) {
    return {
      status: 400,
      body: {
        success: false,
        message: 'Webhook thiếu nội dung hoặc số tiền.',
      },
    };
  }

  const payments = await paymentsRepo.findWebhookPayments(content);
  if (!payments.length) {
    return {
      status: 404,
      body: {
        success: false,
        message: 'Không tìm thấy payment khớp nội dung chuyển khoản.',
      },
    };
  }

  const payment = await refreshExpiredPayment(payments[0]);
  if (!payment) return paymentNotFound();
  return applyTransferToPayment(payment, payload, amount);
}

async function applyTransferToPayment(payment, payload, amount) {
  if (payment.status === 'paid') {
    return { body: { success: true, message: 'Payment đã được xác nhận trước đó.' } };
  }
  if (payment.status === 'refunded') {
    return { body: { success: true, message: 'Payment đã hoàn tiền, không kích hoạt lại gói.' } };
  }
  if (payment.status === 'cancelled') {
    await recordLateTransfer(db, payment, payload);
    return acknowledgeLateTransfer();
  }
  if (Number(payment.amount_vnd) !== Number(amount)) {
    const saved = await recordMismatchedTransfer(payment, payload);
    if (!saved && (await paymentsRepo.latestStatus(payment.id))?.status === 'cancelled') {
      await recordLateTransfer(db, payment, payload);
      return acknowledgeLateTransfer();
    }
    return {
      status: 400,
      body: {
        success: false,
        message: 'Số tiền chuyển khoản không khớp payment.',
      },
    };
  }

  const purchase = await markPaymentAsPaid(payment, payload, 'sepay_webhook_paid');
  if (purchase === undefined) return paymentNotFound();
  if (!purchase) return acknowledgeLateTransfer();

  return confirmedPaymentResult(purchase);
}

function confirmedPaymentResult(purchase) {
  return {
    body: {
      success: true,
      message: 'Xác nhận thanh toán SePay thành công.',
      purchase: {
        plan: purchase.planSnapshot,
        period_quantity: purchase.periodQuantity,
        period_unit: purchase.periodUnit,
        period_months: purchase.periodMonths,
        amount_vnd: purchase.totalAmountVnd,
      },
    },
  };
}

async function getPaymentStatus(user, params) {
  await ensurePaymentPurchaseColumns();
  await ordersRepo.cancelExpiredPendingPayments();
  const orderCode = String(params.orderCode || '').trim();

  if (!orderCode) {
    return {
      status: 400,
      body: {
        success: false,
        message: 'Thiếu orderCode.',
      },
    };
  }

  const rows = await paymentsRepo.findByOrderCode(orderCode);
  if (!rows.length) {
    return {
      status: 404,
      body: {
        success: false,
        message: 'Không tìm thấy payment.',
      },
    };
  }

  if (!(await canAccessPaymentClan(user, rows[0].clan_id))) {
    return {
      status: 403,
      body: {
        success: false,
        message: 'Bạn không có quyền với giao dịch này.',
      },
    };
  }

  const payment = await refreshExpiredPayment(rows[0]);
  if (!payment) return { status: 404, body: { success: false, message: 'Không tìm thấy payment.' } };

  if (payment.status === 'pending' && String(payment.provider || '').toLowerCase() === 'sepay') {
    const reconciliation = await fetchSepayTransactionForPayment(payment);

    if (reconciliation.transaction) {
      const purchase = await markPaymentAsPaid(payment, reconciliation.transaction, 'sepay_reconciliation_paid');
      if (purchase === undefined) return paymentNotFound();
      payment.status = purchase ? 'paid' : 'cancelled';
      if (purchase) payment.paid_at = new Date();
      payment.reconciliation = {
        checked: true,
        matched: true,
        transaction_id: reconciliation.transaction.id || null,
      };
    } else {
      // Webhook có thể đã xác nhận đơn trong lúc chờ SePay trả lời.
      Object.assign(payment, await paymentsRepo.latestStatus(payment.id));
      payment.reconciliation = {
        checked: reconciliation.checked,
        matched: false,
        reason: reconciliation.reason || null,
        status: reconciliation.status || null,
        transaction_count: reconciliation.transaction_count || 0,
      };
    }
  }

  return {
    body: {
      success: true,
      payment,
    },
  };
}

async function cancelPendingPayment(user, params) {
  await ensurePaymentPurchaseColumns();
  await ordersRepo.cancelExpiredPendingPayments();
  const { paymentId } = params;

  const [rows] = await ordersRepo.findPaymentForCancellation(paymentId);

  if (!rows.length) {
    return {
      status: 404,
      body: {
        success: false,
        message: 'Không tìm thấy giao dịch.',
      },
    };
  }

  const payment = rows[0];

  if (!(await canAccessPaymentClan(user, payment.clan_id))) {
    return {
      status: 403,
      body: {
        success: false,
        message: 'Bạn không có quyền với giao dịch này.',
      },
    };
  }
  const cancelled = payment.status === 'pending' && await paymentsRepo.cancelIfPending(payment.id);
  if (!cancelled || isPaymentOlderThan24Hours(payment)) {
    return {
      status: 400,
      body: {
        success: false,
        message: 'Chỉ có thể hủy giao dịch đang chờ thanh toán.',
      },
    };
  }

  return {
    body: {
      success: true,
      message: 'Đã hủy giao dịch chờ thanh toán.',
    },
  };
}

module.exports = {
  createSepayPayment,
  handleSepayWebhook,
  getPaymentStatus,
  cancelPendingPayment,
  markPaymentAsPaid,
};
