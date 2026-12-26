import i18n from "../../../i18n/i18n";
import { getPlanCodeKey } from "./billingPlans.js";

function getPlanPeriodUnit(plan) {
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

  return { getPlanPeriodUnit, getPlanNameText, getPlanDescriptionText, getProviderLabel, getStatusText };
}
