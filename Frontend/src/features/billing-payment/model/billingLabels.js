import i18n from "../../../i18n/i18n";
import { getPlanCodeKey, isLifetimeCycle } from "./billingPlans.js";

function getPlanPeriodUnit(plan) {
  if (isLifetimeCycle(plan)) return i18n.t("billingPayment.period.lifetime");
  return String(plan?.billing_cycle || "monthly").toLowerCase() === "yearly" ? i18n.t("billingPayment.period.year") : i18n.t("billingPayment.period.month");
}

export function getBillingLabels(t) {
  const getPlanNameText = (plan) => {
    const key = getPlanCodeKey(plan?.code || plan?.plan_code || plan?.name || plan?.plan_name);
    return t(`billingPayment.planCatalog.${key}.name`, {
      defaultValue: plan?.name || plan?.plan_name || plan?.code || plan?.plan_code || t("billingPayment.history.unknown"),
    });
  };

  const getPlanDescriptionText = (plan) => {
    const key = getPlanCodeKey(plan?.code || plan?.plan_code || plan?.name || plan?.plan_name);
    return t(`billingPayment.planCatalog.${key}.description`, {
      defaultValue: plan?.description || "",
    });
  };

  const getProviderLabel = (provider) =>
    !provider || provider === "manual" ? t("billingPayment.history.manualProvider") : provider;

  const getStatusText = (status) =>
    t(`billingPayment.statusLabel.${String(status || "pending").toLowerCase()}`, {
      defaultValue: status || "pending",
    });

  // "2 tháng", "1 năm"; gói trọn đời không đếm kỳ.
  const getPeriodText = (item, quantity = item?.period_quantity) =>
    isLifetimeCycle(item) ? getPlanPeriodUnit(item) : `${quantity || 1} ${getPlanPeriodUnit(item)}`;

  return { getPlanPeriodUnit, getPeriodText, getPlanNameText, getPlanDescriptionText, getProviderLabel, getStatusText };
}
