const crypto = require('crypto');
const db = require('../../config/db');
const paymentsRepo = require('./payment.repository');
const ordersRepo = require('./paymentOrder.repository');
const {
  extractSepayAmount,
  extractSepayContent,
  getTransactionAmountIn,
  normalizeTransactionContent,
} = require('./sepay.service');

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

// null = không có hạn (gói trọn đời), cùng cách ghi với nâng cấp thủ công.
function defaultPeriodMonths(billingCycle) {
  if (billingCycle === 'lifetime') return null;
  return billingCycle === 'yearly' ? 12 : 1;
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
        ? defaultPeriodMonths(billingCycle)
        : Number(payment.period_months),
    unitAmountVnd: Number(payment.unit_amount_vnd || payment.plan_price_vnd || payment.amount_vnd || 0),
    totalAmountVnd: Number(payment.amount_vnd || 0),
  };
}

// SePay gửi lại cùng một giao dịch thì khóa không đổi nên không ghi thành hai lần chuyển.
function transferKey(id, reference, content) {
  return String(id || reference || crypto.createHash('sha256').update(JSON.stringify(content)).digest('hex'));
}

const bankReference = (payload) => payload.referenceCode || payload.reference_number || payload.reference;

function recordMismatchedTransfer(payment, payload, executor) {
  return paymentsRepo.recordMismatch(payment.id, transferKey(payload.id, bankReference(payload), payload), payload, executor);
}

// Một lần chuyển ghi mã của nhiều đơn: không đoán hộ khách, lưu vào từng đơn để quản trị đối soát.
async function recordAmbiguousTransfer(payments, payload) {
  for (const payment of payments) {
    if (payment.status === 'pending') await recordMismatchedTransfer(payment, payload);
    if (payment.status === 'cancelled') await recordLateTransfer(db, payment, payload);
  }
}

// Mã tham chiếu của ngân hàng giống nhau ở webhook và API đối soát, còn id thì chưa chắc.
const transactionIdOf = (payload) => String(bankReference(payload) || payload.id || '').trim().slice(0, 255) || null;

const transferText = (payload) => [
  extractSepayContent(payload), normalizeTransactionContent(payload), bankReference(payload), payload.code,
].filter(Boolean).join(' ');

async function recordLateTransfer(connection, payment, payload) {
  const transfer = {
    id: payload.id,
    reference: bankReference(payload),
    amount: extractSepayAmount(payload) || getTransactionAmountIn(payload),
    content: extractSepayContent(payload) || normalizeTransactionContent(payload),
    transactionDate: payload.transactionDate || payload.transaction_date,
    transferType: payload.transferType || payload.transfer_type,
    gateway: payload.gateway,
  };
  const key = transferKey(transfer.id, transfer.reference, transfer);
  await paymentsRepo.recordCancelledTransfer(connection, payment.id, key, transfer);
}

// Trả về thông tin mua khi đơn đã được ghi nhận; null khi đơn đã hủy (tiền được lưu để đối soát);
// undefined khi đơn không còn hoặc đã hoàn tiền, không ghi nhận gì;
// false khi giao dịch còn dính tới đơn khác (tiền được lưu để đối soát, đơn vẫn chờ).
async function markPaymentAsPaid(payment = {}, rawPayload = {}, source = 'sepay_webhook_paid') {
  const purchase = buildPurchaseFromPayment(payment);
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    // Khóa dòng thanh toán và chỉ ghi nhận một lần: webhook gửi trùng không được cộng hạn lần nữa.
    const [lockedRows] = await ordersRepo.lockPayment(connection, payment.id);
    if (!lockedRows.length || lockedRows[0].status === 'refunded') {
      await connection.rollback();
      return undefined;
    }
    if (lockedRows[0].status === 'paid') {
      await connection.rollback();
      return purchase;
    }

    if (lockedRows[0].status === 'cancelled') {
      await recordLateTransfer(connection, payment, rawPayload);
      await connection.commit();
      return null;
    }

    const transactionId = transactionIdOf(rawPayload);
    if (await paymentsRepo.belongsToOtherPayment(connection, payment.id, transactionId, transferText(rawPayload))) {
      await recordMismatchedTransfer(payment, rawPayload, connection);
      await connection.commit();
      return false;
    }

    // Mua tiếp cùng gói khi gói còn hạn thì cộng dồn vào hạn hiện tại thay vì tính lại từ bây giờ.
    const [subRows] = await ordersRepo.lockSubscription(connection, payment.clan_id);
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

    await ordersRepo.updatePaidPayment(connection, payment, purchase, baseTime, source, rawPayload, transactionId);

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

module.exports = {
  recordAmbiguousTransfer,
  recordMismatchedTransfer,
  recordLateTransfer,
  markPaymentAsPaid,
};
