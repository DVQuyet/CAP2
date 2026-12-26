const paymentService = require('./payment.service');

function send(res, { status, body }) {
  return status ? res.status(status).json(body) : res.json(body);
}

async function createSepayPayment(req, res) {
  try {
    const result = await paymentService.createSepayPayment(req.user, req.body);
    return send(res, result);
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
    const result = await paymentService.handleSepayWebhook(req.headers, payload);
    return send(res, result);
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
    const result = await paymentService.getPaymentStatus(req.user, req.params);
    return send(res, result);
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
    const result = await paymentService.cancelPendingPayment(req.user, req.params);
    return send(res, result);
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
  markPaymentAsPaid: paymentService.markPaymentAsPaid,
};
