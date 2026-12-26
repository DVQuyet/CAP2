import { formatDateVN } from "../../../shared/utils/dateFormat.js";
import { isLifetimeCycle } from "./billingPlans.js";

// Hạn dùng của một giao dịch. Hạn trống chỉ có nghĩa "không thời hạn" với gói trọn đời và gói miễn phí.
export function getExpiryText(payment, t) {
  if (payment.period_expires_at) return formatDateVN(payment.period_expires_at);
  if (isLifetimeCycle(payment) || payment.billing_cycle === "free") return t("billingPayment.currentPlan.unlimited");
  return t(payment.status === "paid" ? "billingPayment.history.unknown" : "billingPayment.history.unpaid");
}
