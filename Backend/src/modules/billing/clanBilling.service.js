const { getManagerClanId } = require('../manager/managerClan.service');
const { isAdmin: isAdminRole, isManager } = require('../../config/permissions');
const {
  getClanBillingStatus,
  ensurePaymentPurchaseColumns,
  normalizePurchaseQuantity,
  buildPurchaseSummary,
} = require('./billing.service');
const repository = require('./billing.repository');

function getSepayQrUrl({ amount, orderCode }) {
  const bankBin = process.env.SEPAY_BANK_BIN;
  const bankAccount = process.env.SEPAY_BANK_ACCOUNT;
  const accountName = process.env.SEPAY_ACCOUNT_NAME || '';
  const template = process.env.SEPAY_QR_TEMPLATE || 'compact2';

  if (!bankBin || !bankAccount || !orderCode) {
    return null;
  }

  const params = new URLSearchParams({
    amount: String(amount || 0),
    addInfo: orderCode,
    accountName,
  });

  return `https://img.vietqr.io/image/${bankBin}-${bankAccount}-${template}.png?${params.toString()}`;
}

async function assertCanViewClanBilling(user, clanId) {
  if (isAdminRole(user)) {
    return { ok: true };
  }

  if (isManager(user)) {
    // Cùng cách xác định dòng họ với các trang quản lý khác (hồ sơ người, rồi account_clans).
    const managerClanId = await getManagerClanId(user.id);

    if (!managerClanId) {
      return {
        ok: false,
        status: 404,
        message: 'Không xác định được dòng họ của manager.',
      };
    }

    if (Number(managerClanId) !== Number(clanId)) {
      return {
        ok: false,
        status: 403,
        message: 'Manager chỉ được xem billing của dòng họ mình.',
      };
    }

    return { ok: true };
  }

  return {
    ok: false,
    status: 403,
    message: 'Không có quyền xem billing.',
  };
}

async function getClanBilling(user, params) {
  const clanId = Number(params.clanId);

  if (!Number.isFinite(clanId) || clanId <= 0) {
    return { status: 400, body: {
      success: false,
      message: 'clanId không hợp lệ.',
    } };
  }

  const permission = await assertCanViewClanBilling(user, clanId);

  if (!permission.ok) {
    return { status: permission.status, body: {
      success: false,
      message: permission.message,
    } };
  }

  const billing = await getClanBillingStatus(clanId);

  if (!billing) {
    return { status: 404, body: {
      success: false,
      message: 'Clan chưa có gói sử dụng.',
    } };
  }

  return { body: {
    success: true,
    billing,
  } };
}

async function getClanPayments(user, params) {
  await ensurePaymentPurchaseColumns();
  const clanId = Number(params.clanId);

  if (!Number.isFinite(clanId) || clanId <= 0) {
    return { status: 400, body: {
      success: false,
      message: 'clanId không hợp lệ.',
    } };
  }

  const permission = await assertCanViewClanBilling(user, clanId);

  if (!permission.ok) {
    return { status: permission.status, body: {
      success: false,
      message: permission.message,
    } };
  }

  await repository.cancelExpiredPayments(clanId);

  const [payments] = await repository.listClanPayments(clanId);

  const paymentsWithQr = payments.map((payment) => {
    const status = String(payment.status || '').toLowerCase();
    const provider = String(payment.provider || '').toLowerCase();

    const canGenerateQr =
      provider === 'sepay' &&
      status === 'pending' &&
      payment.order_code;

    return {
      ...payment,
      transfer_content: payment.order_code,
      qr_url: canGenerateQr
        ? getSepayQrUrl({
            amount: payment.amount_vnd,
            orderCode: payment.order_code,
          })
        : null,
      bank_bin: canGenerateQr ? process.env.SEPAY_BANK_BIN || null : null,
      bank_account: canGenerateQr ? process.env.SEPAY_BANK_ACCOUNT || null : null,
      account_name: canGenerateQr ? process.env.SEPAY_ACCOUNT_NAME || null : null,
    };
  });

  return { body: {
    success: true,
    payments: paymentsWithQr,
  } };
}

async function withBillingConnection(run, onError) {
  let connection;

  try {
    connection = await repository.getConnection();
    return await run(connection);
  } catch (error) {
    // Kết nối hỏng thì rollback cũng lỗi; vẫn phải trả lỗi gốc theo mẫu chung.
    await connection?.rollback().catch((rollbackError) => {
      console.error('manualUpgradeClan rollback error:', rollbackError);
    });
    return onError(error);
  } finally {
    connection?.release();
  }
}

async function manualUpgradeClan(connection, user, params, input, getContentType) {
  await ensurePaymentPurchaseColumns(connection);
  const clanId = Number(params.clanId);
  const body = input || {};

  const planCode = String(body.plan_code || body.planCode || '').trim().toUpperCase();

  if (!Number.isFinite(clanId) || clanId <= 0) {
    return { status: 400, body: {
      success: false,
      message: 'clanId không hợp lệ.',
    } };
  }

  if (!planCode) {
    return { status: 400, body: {
      success: false,
      message: 'Thiếu plan_code.',
      received_body: body,
      content_type: getContentType() || null,
    } };
  }

  const [plans] = await repository.findActivePlan(connection, planCode);

  if (!plans.length) {
    return { status: 404, body: {
      success: false,
      message: 'Không tìm thấy gói.',
    } };
  }

  const plan = plans[0];
  const purchase = buildPurchaseSummary(plan, normalizePurchaseQuantity(body, plan));

  await connection.beginTransaction();

  await repository.upsertSubscription(connection, clanId, plan, purchase);

  await repository.insertManualPayment(connection, clanId, plan, purchase, user);

  await connection.commit();

  // Đã ghi xong: đọc lại lỗi mà báo thất bại thì admin bấm lại và ghi lần hai.
  // Dùng lại connection đang giữ: xin thêm một kết nối khi pool đã cạn thì các yêu cầu chờ lẫn nhau.
  const billing = await getClanBillingStatus(clanId, connection).catch((error) => {
    console.error('manualUpgradeClan read back error:', error);
    return null;
  });

  return { body: {
    success: true,
    message: 'Đã nâng cấp gói thủ công.',
    billing,
  } };
}

module.exports = { getClanBilling, getClanPayments, withBillingConnection, manualUpgradeClan };
