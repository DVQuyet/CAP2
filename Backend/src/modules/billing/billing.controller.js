const plans = require('./billingPlan.service');
const billing = require('./clanBilling.service');

function send(res, { status, body }) {
  return status ? res.status(status).json(body) : res.json(body);
}

async function getPlans(req, res) {
  try {
    const result = await plans.getPlans(req.user);
    return send(res, result);
  } catch (error) {
    console.error('getPlans error:', error);

    return res.status(500).json({
      success: false,
      message: 'Không lấy được danh sách gói.',
    });
  }
}

async function getClanBilling(req, res) {
  try {
    const result = await billing.getClanBilling(req.user, req.params);
    return send(res, result);
  } catch (error) {
    console.error('getClanBilling error:', error);

    return res.status(500).json({
      success: false,
      message: 'Không lấy được thông tin gói clan.',
    });
  }
}

async function getClanPayments(req, res) {
  try {
    const result = await billing.getClanPayments(req.user, req.params);
    return send(res, result);
  } catch (error) {
    console.error('getClanPayments error:', error);

    return res.status(500).json({
      success: false,
      message: 'Không lấy được lịch sử thanh toán.',
    });
  }
}

async function manualUpgradeClan(req, res) {
  return billing.withBillingConnection(async connection => {
    const result = await billing.manualUpgradeClan(
      connection, req.user, req.params, req.body, () => req.headers['content-type']
    );
    return send(res, result);
  }, error => {
    console.error('manualUpgradeClan error:', error);

    return res.status(500).json({
      success: false,
      message: 'Không nâng cấp thủ công được.',
    });
  });
}

async function createPlan(req, res) {
  try {
    const result = await plans.createPlan(req.body);
    return send(res, result);
  } catch (error) {
    console.error('createPlan error:', error);
    const status = error.status || (error.code === 'ER_DUP_ENTRY' ? 409 : 500);
    return res.status(status).json({
      success: false,
      message: error.code === 'ER_DUP_ENTRY' ? 'Mã gói đã tồn tại.' : ((error.status && error.message) || 'Không thêm được gói sử dụng.'),
    });
  }
}

async function updatePlan(req, res) {
  try {
    const result = await plans.updatePlan(req.params, req.body);
    return send(res, result);
  } catch (error) {
    console.error('updatePlan error:', error);
    const status = error.status || (error.code === 'ER_DUP_ENTRY' ? 409 : 500);
    return res.status(status).json({
      success: false,
      message: error.code === 'ER_DUP_ENTRY' ? 'Mã gói đã tồn tại.' : ((error.status && error.message) || 'Không cập nhật được gói sử dụng.'),
    });
  }
}

module.exports = {
  getPlans,
  createPlan,
  updatePlan,
  getClanBilling,
  getClanPayments,
  manualUpgradeClan,
};
