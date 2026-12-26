const db = require('../../config/db');
const repository = require('./billing.repository');
const { ensurePaymentPurchaseColumns } = repository;

function normalizePurchaseQuantity(body = {}, plan = {}) {
  const billingCycle = String(plan.billing_cycle || '').toLowerCase();
  const raw =
    body.period_quantity ??
    body.periodQuantity ??
    body.quantity ??
    body.qty ??
    (billingCycle === 'yearly' ? body.years : body.months) ??
    1;

  const quantity = Number(raw);
  const safeQuantity = Number.isFinite(quantity) && quantity > 0 ? Math.floor(quantity) : 1;
  return Math.min(safeQuantity, 120);
}

function getPurchasePeriod(plan = {}, quantity = 1) {
  const billingCycle = String(plan.billing_cycle || 'monthly').toLowerCase();
  const safeQuantity = Math.max(1, Math.floor(Number(quantity) || 1));

  if (billingCycle === 'yearly') {
    return {
      quantity: safeQuantity,
      unit: 'year',
      months: safeQuantity * 12,
    };
  }

  if (billingCycle === 'lifetime') {
    return {
      quantity: 1,
      unit: 'lifetime',
      months: null,
    };
  }

  return {
    quantity: safeQuantity,
    unit: 'month',
    months: safeQuantity,
  };
}

function buildPlanSnapshot(plan = {}) {
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description || null,
    price_vnd: Number(plan.price_vnd || 0),
    billing_cycle: plan.billing_cycle,
    person_limit: Number(plan.person_limit || 0),
    account_limit: Number(plan.account_limit || 0),
  };
}

function buildPurchaseSummary(plan = {}, quantity = 1) {
  const period = getPurchasePeriod(plan, quantity);
  const unitAmount = Number(plan.price_vnd || 0);
  return {
    planSnapshot: buildPlanSnapshot(plan),
    billingCycle: String(plan.billing_cycle || 'monthly').toLowerCase(),
    periodQuantity: period.quantity,
    periodUnit: period.unit,
    periodMonths: period.months,
    unitAmountVnd: unitAmount,
    totalAmountVnd: unitAmount * period.quantity,
  };
}

async function getClanUsage(clanId, connection = db) {
  const [peopleRows] = await repository.countPeople(clanId, connection);
  const [accountRows] = await repository.countAccounts(clanId, connection);

  return {
    current_people: Number(peopleRows[0]?.current_people || 0),
    current_accounts: Number(accountRows[0]?.current_accounts || 0),
  };
}

async function getClanBillingStatus(clanId, connection = db) {
  const [rows] = await repository.findClanSubscription(clanId, connection);

  if (!rows.length) {
    return null;
  }

  const usage = await getClanUsage(clanId, connection);
  const billing = rows[0];

  return {
    ...billing,
    ...usage,
    is_person_limit_reached: usage.current_people >= Number(billing.person_limit),
    is_account_limit_reached: usage.current_accounts >= Number(billing.account_limit),
  };
}

async function ensureFreeSubscriptionForClan(clanId, connection = db) {
  const normalizedClanId = Number(clanId);
  if (!Number.isFinite(normalizedClanId) || normalizedClanId <= 0) {
    const error = new Error('clan_id khong hop le');
    error.status = 400;
    throw error;
  }

  const [plans] = await repository.findFreePlan(connection);

  if (!plans.length) {
    const error = new Error('Khong tim thay goi Free dang hoat dong');
    error.status = 500;
    throw error;
  }

  await repository.insertFreeSubscription(normalizedClanId, plans[0].id, connection);

  return { clan_id: normalizedClanId, plan_id: plans[0].id, status: 'free' };
}

async function ensureCanAddPerson(clanId, connection = db) {
  const billing = await getClanBillingStatus(clanId, connection);

  if (!billing) {
    return {
      ok: false,
      status: 403,
      code: 'NO_SUBSCRIPTION',
      message: 'Clan chưa có gói sử dụng.',
    };
  }

  const isExpired =
    billing.expires_at &&
    new Date(billing.expires_at).getTime() <= Date.now() &&
    billing.status !== 'free';

  if (isExpired) {
    return {
      ok: false,
      status: 403,
      code: 'SUBSCRIPTION_EXPIRED',
      message: 'Gói sử dụng đã hết hạn.',
      billing,
    };
  }

  if (Number(billing.current_people) >= Number(billing.person_limit)) {
    return {
      ok: false,
      status: 403,
      code: 'PERSON_LIMIT_REACHED',
      message: `Gói ${billing.plan_name} chỉ cho phép tối đa ${billing.person_limit} người trong cây gia phả.`,
      billing,
    };
  }

  return {
    ok: true,
    billing,
  };
}

async function ensureCanAddAccount(clanId, connection = db) {
  const billing = await getClanBillingStatus(clanId, connection);

  if (!billing) {
    return {
      ok: false,
      status: 403,
      code: 'NO_SUBSCRIPTION',
      message: 'Clan chưa có gói sử dụng.',
    };
  }

  const isExpired =
    billing.expires_at &&
    new Date(billing.expires_at).getTime() <= Date.now() &&
    billing.status !== 'free';

  if (isExpired) {
    return {
      ok: false,
      status: 403,
      code: 'SUBSCRIPTION_EXPIRED',
      message: 'Gói sử dụng đã hết hạn.',
      billing,
    };
  }

  if (Number(billing.current_accounts) >= Number(billing.account_limit)) {
    return {
      ok: false,
      status: 403,
      code: 'ACCOUNT_LIMIT_REACHED',
      message: `Gói ${billing.plan_name} chỉ cho phép tối đa ${billing.account_limit} tài khoản đăng nhập trong dòng họ.`,
      billing,
    };
  }

  return {
    ok: true,
    billing,
  };
}

module.exports = {
  getClanUsage,
  getClanBillingStatus,
  ensureFreeSubscriptionForClan,
  ensureCanAddPerson,
  ensureCanAddAccount,
  ensurePaymentPurchaseColumns,
  normalizePurchaseQuantity,
  buildPurchaseSummary,
};
