// Hỏi SePay về đơn đang chờ: webhook có thể đến muộn hoặc không đến.
const paymentsRepo = require('./payment.repository');
const { markPaymentAsPaid } = require('./paymentSettlement.service');
const { fetchSepayTransactionForPayment } = require('./sepay.service');

// Cập nhật thẳng trạng thái mới vào payment. Trả false khi đơn không còn.
async function reconcilePayment(payment) {
  if (payment.status !== 'pending' || String(payment.provider || '').toLowerCase() !== 'sepay') return true;
  const reconciliation = await fetchSepayTransactionForPayment(payment);

  if (reconciliation.transaction) {
    const purchase = await markPaymentAsPaid(payment, reconciliation.transaction, 'sepay_reconciliation_paid');
    if (purchase === undefined) return false;
    if (purchase === false) {
      payment.reconciliation = { checked: true, matched: false, reason: 'ambiguous_transfer' };
      return true;
    }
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
  return true;
}

module.exports = { reconcilePayment };
