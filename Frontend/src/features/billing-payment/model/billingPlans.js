export function getClanName(clan) {
  return clan?.clan_name || clan?.name || `Clan #${clan?.id}`;
}

export function getPlanCodeKey(planCodeOrName) {
  return (
    String(planCodeOrName || "")
      .trim()
      .toLowerCase()
      .replace(/family\s*plus/g, "plus")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "unknown"
  );
}

// Success messages come from translated strings, so match the wording in both languages.
export function isSuccessMessage(message) {
  return /thành công|Đã nâng cấp|successful|successfully|upgraded/i.test(String(message || ""));
}

export function formatMoney(value) {
  return `${Number(value || 0).toLocaleString("vi-VN")}đ`;
}

// Gói trọn đời: mua một lần, hạn dùng để trống (NULL). Nhận cả gói lẫn giao dịch.
export function isLifetimeCycle(item) {
  return [item?.billing_cycle, item?.period_unit].some((value) => String(value || "").toLowerCase() === "lifetime");
}

export function hasPeriodPicker(plan) {
  return String(plan?.billing_cycle || "").toLowerCase() !== "free" && !isLifetimeCycle(plan);
}

export function getPlanPeriodQuantity(plan, quantities) {
  if (isLifetimeCycle(plan)) return 1;
  const value = Number(quantities?.[plan?.id] || 1);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 1;
}

export function getPlanTotalAmount(plan, quantities) {
  return Number(plan?.price_vnd || 0) * getPlanPeriodQuantity(plan, quantities);
}

export function normalizePlanCode(planCode) {
  return String(planCode || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_")
    .replace(/-/g, "_");
}

export function paymentMatchesPlanPurchase(payment, plan, periodQuantity) {
  if (!payment || !plan) return false;
  const samePlan = normalizePlanCode(payment.plan_code) === normalizePlanCode(plan.code);
  const paymentQuantity = Number(payment.period_quantity || 1);
  const paymentAmount = Number(payment.amount_vnd || 0);
  const expectedAmount = Number(plan.price_vnd || 0) * Number(periodQuantity || 1);
  return samePlan && paymentQuantity === Number(periodQuantity) && paymentAmount === expectedAmount;
}

export function getEmptyPlanForm() {
  return {
    code: "",
    name: "",
    description: "",
    price_vnd: 0,
    billing_cycle: "monthly",
    person_limit: 0,
    account_limit: 0,
    is_active: true,
  };
}

export function toPlanForm(plan) {
  return {
    code: plan?.code || "",
    name: plan?.name || "",
    description: plan?.description || "",
    price_vnd: Number(plan?.price_vnd || 0),
    billing_cycle: plan?.billing_cycle || "monthly",
    person_limit: Number(plan?.person_limit || 0),
    account_limit: Number(plan?.account_limit || 0),
    is_active: plan?.is_active !== 0 && plan?.is_active !== false,
  };
}

export function getPlanPayload(planForm) {
  return {
    ...planForm,
    price_vnd: Number(planForm.price_vnd || 0),
    person_limit: Number(planForm.person_limit || 0),
    account_limit: Number(planForm.account_limit || 0),
    is_active: Boolean(planForm.is_active),
  };
}

export function getPurchaseQuantity(value) {
  return Math.min(120, Math.max(1, Math.floor(Number(value) || 1)));
}

export function getUsagePercentages(billing) {
  const usagePeoplePercent = billing?.person_limit ? Math.min(100, Math.round((Number(billing.current_people || 0) / Number(billing.person_limit || 1)) * 100)) : 0;
  const usageAccountsPercent = billing?.account_limit ? Math.min(100, Math.round((Number(billing.current_accounts || 0) / Number(billing.account_limit || 1)) * 100)) : 0;
  return { usagePeoplePercent, usageAccountsPercent };
}
