import { normalizePlanCode } from "./billingPlans.js";

const planRank = {
  FREE: 0,
  BASIC: 1,
  PRO: 2,
  PLUS: 3,
};

const getPlanRank = (planCode) => {
  return planRank[normalizePlanCode(planCode)] ?? 0;
};

const PENDING_LIFETIME_MS = 24 * 60 * 60 * 1000; // máy chủ tự hủy đơn chờ quá 24 giờ

// Đơn đã hủy, hoặc đơn chờ quá 24 giờ mà trang chưa tải lại nên vẫn thấy "pending".
export const isPaymentExpired = (payment, now = Date.now()) => {
  const status = String(payment?.status || "").toLowerCase();
  if (status === "cancelled") return true;
  return status === "pending" && now - Date.parse(payment.created_at) > PENDING_LIFETIME_MS;
};

export function getBillingStatus(billing, payments, now = Date.now()) {
  const isBillingActive =
    billing?.status === "active" &&
    (!billing.expires_at || new Date(billing.expires_at) > new Date()); // hạn NULL = gói trọn đời

  const currentPlanRank = getPlanRank(billing?.plan_code);

  const activePendingPayment = payments.find((payment) => {
    return String(payment.status || "").toLowerCase() === "pending" && !isPaymentExpired(payment, now);
  });

  const isPlanDowngrade = (planCode) => {
    return isBillingActive && getPlanRank(planCode) < currentPlanRank;
  };

  const getPaymentStatusText = (payment, t) => {
    const status = String(payment?.status || "pending").toLowerCase();
    if (status === "paid") {
      return t("billingPayment.status.paid");
    }

    if (status === "pending") {
      if (isPaymentExpired(payment, now)) {
        return t("billingPayment.status.pendingExpired");
      }
      if (isPlanDowngrade(payment.plan_code)) {
        return t("billingPayment.status.pendingDowngrade");
      }
      return t("billingPayment.status.pendingActive");
    }

    if (status === "cancelled") {
      return t("billingPayment.status.cancelled");
    }

    return t("billingPayment.status.ended");
  };

  return { activePendingPayment, isPlanDowngrade, getPaymentStatusText };
}
