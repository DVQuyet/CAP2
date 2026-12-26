const { isAdmin: isAdminRole } = require('../../config/permissions');
const repository = require('./billing.repository');

async function getPlans(user) {
  const isAdmin = isAdminRole(user);
  const [plans] = await repository.listPlans(isAdmin);

  return { body: {
    success: true,
    plans,
  } };
}

function setPlanLimits(payload, partial, rawPersonLimit, rawAccountLimit) {
  if (!partial || rawPersonLimit !== undefined) {
    const limit = Number(rawPersonLimit);
    if (!Number.isInteger(limit) || limit < 0) {
      const error = new Error('Giới hạn hồ sơ không hợp lệ.');
      error.status = 400;
      throw error;
    }
    payload.person_limit = limit;
  }

  if (!partial || rawAccountLimit !== undefined) {
    const limit = Number(rawAccountLimit);
    if (!Number.isInteger(limit) || limit < 0) {
      const error = new Error('Giới hạn tài khoản không hợp lệ.');
      error.status = 400;
      throw error;
    }
    payload.account_limit = limit;
  }
}

function normalizePlanPayload(body = {}, { partial = false } = {}) {
  const rawCode = body.code ?? body.plan_code ?? body.planCode;
  const rawName = body.name;
  const rawDescription = body.description;
  const rawPrice = body.price_vnd ?? body.priceVnd ?? body.price;
  const rawCycle = body.billing_cycle ?? body.billingCycle;
  const rawPersonLimit = body.person_limit ?? body.personLimit;
  const rawAccountLimit = body.account_limit ?? body.accountLimit;
  const rawActive = body.is_active ?? body.isActive;

  const payload = {};

  if (!partial || rawCode !== undefined) {
    const code = String(rawCode || '').trim().toUpperCase().replace(/\s+/g, '_');
    if (!code) {
      const error = new Error('Vui lòng nhập mã gói.');
      error.status = 400;
      throw error;
    }
    payload.code = code;
  }

  if (!partial || rawName !== undefined) {
    const name = String(rawName || '').trim();
    if (!name) {
      const error = new Error('Vui lòng nhập tên gói.');
      error.status = 400;
      throw error;
    }
    payload.name = name;
  }

  if (!partial || rawDescription !== undefined) {
    payload.description = rawDescription == null ? null : String(rawDescription).trim();
  }

  if (!partial || rawPrice !== undefined) {
    const price = Number(rawPrice || 0);
    if (!Number.isFinite(price) || price < 0) {
      const error = new Error('Giá gói không hợp lệ.');
      error.status = 400;
      throw error;
    }
    payload.price_vnd = Math.round(price);
  }

  if (!partial || rawCycle !== undefined) {
    const cycle = String(rawCycle || 'monthly').trim().toLowerCase();
    if (!['free', 'monthly', 'yearly'].includes(cycle)) {
      const error = new Error('Chu kỳ gói không hợp lệ. Chỉ hỗ trợ free, monthly hoặc yearly.');
      error.status = 400;
      throw error;
    }
    payload.billing_cycle = cycle;
  }

  setPlanLimits(payload, partial, rawPersonLimit, rawAccountLimit);

  if (!partial || rawActive !== undefined) {
    payload.is_active = rawActive === false || rawActive === 0 || rawActive === '0' || String(rawActive).toLowerCase() === 'false' ? 0 : 1;
  }

  return payload;
}

async function createPlan(body) {
  const payload = normalizePlanPayload(body || {});

  const [result] = await repository.insertPlan(payload);
  // Đã thêm xong: đọc lại lỗi mà báo thất bại thì admin gửi lại và nhận "Mã gói đã tồn tại".
  const [rows] = await repository.findPlanById(result.insertId).catch((error) => {
    console.error('createPlan read back error:', error);
    return [[]];
  });

  return { status: 201, body: {
    success: true,
    message: 'Đã thêm gói sử dụng.',
    plan: rows[0] || { id: result.insertId, ...payload },
  } };
}

async function updatePlan(params, body) {
  const planId = Number(params.planId);
  if (!Number.isInteger(planId) || planId <= 0) {
    return { status: 400, body: { success: false, message: 'planId không hợp lệ.' } };
  }

  const payload = normalizePlanPayload(body || {}, { partial: true });
  const keys = Object.keys(payload);
  if (!keys.length) {
    return { status: 400, body: { success: false, message: 'Không có dữ liệu để cập nhật.' } };
  }

  await repository.updatePlan(planId, keys, payload);

  const [rows] = await repository.findPlanById(planId);
  if (!rows.length) {
    return { status: 404, body: { success: false, message: 'Không tìm thấy gói sử dụng.' } };
  }

  return { body: {
    success: true,
    message: 'Đã cập nhật gói sử dụng.',
    plan: rows[0],
  } };
}

module.exports = { getPlans, createPlan, updatePlan };
