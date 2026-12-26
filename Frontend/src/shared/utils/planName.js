import { getPlanCodeKey } from "./planCode.js";

// Tên gói cước theo ngôn ngữ giao diện. Tên trong DB là tiếng Việt ("Miễn phí") nên bản tiếng Anh phải dịch theo mã gói
// (code): FREE → billingPayment.planCatalog.free.name. Gói lạ (admin tự tạo, chưa có trong i18n) thì giữ tên gốc.
export function planCodeKey(planCodeOrName) {
  const value = String(planCodeOrName || "").toLowerCase();
  if (!/[a-z0-9]/.test(value)) return "";
  // Giữ cách nhận cả FAMILY_PLUS và FAMILY-PLUS như Family Plus.
  return getPlanCodeKey(value.replace(/[_-]/g, " "));
}

export function localizedPlanName(plan, t) {
  const original = String(plan?.name || plan?.plan_name || plan?.code || plan?.plan_code || "").trim();
  const key = planCodeKey(plan?.code || plan?.plan_code || plan?.name || plan?.plan_name);
  if (!key || typeof t !== "function") return original;
  const i18nKey = `billingPayment.planCatalog.${key}.name`;
  const text = t(i18nKey, { defaultValue: original });
  return typeof text === "string" && text && text !== i18nKey ? text : original;
}
