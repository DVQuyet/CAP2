import { useState } from "react";
import { manualUpgradeClan } from "../../../api/billingService";
import {
  createSepayPayment,
  getPaymentStatus,
  cancelPendingPayment,
} from "../../../api/paymentService";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { getPlanPeriodQuantity, getPurchaseQuantity, paymentMatchesPlanPurchase } from "../model/billingPlans.js";
import { isPaymentExpired } from "../model/billingStatus.js";
import { getNewPaymentDialog, getPaymentPayload, getSelectedPaymentDialog } from "../model/paymentDialog.js";

function usePaymentStatus(t, { clanId, paymentDialog, setPaymentDialog, setMessage, loadBillingForClan }) {
  const [paymentChecking, setPaymentChecking] = useState(false);

  const checkCurrentPaymentStatus = async () => {
    if (!paymentDialog?.orderCode) return;

    try {
      setPaymentChecking(true);
      setMessage("");

      const result = await getPaymentStatus(paymentDialog.orderCode);
      const payment = result?.payment;

      if (payment?.status === "paid") {
        setPaymentDialog((prev) =>
          prev
            ? {
                ...prev,
                status: "paid",
              }
            : prev
        );

        await loadBillingForClan(clanId);
        setMessage(t("billingPayment.messages.paySuccess"));
        return;
      }

      setPaymentDialog((prev) =>
        prev
          ? {
              ...prev,
              status: payment?.status || "pending",
            }
          : prev
      );

      if (payment?.reconciliation?.reason === "missing_api_token") {
        setMessage(t("billingPayment.messages.missingApiToken"));
        return;
      }

      if (payment?.reconciliation?.reason === "api_error") {
        setMessage(t("billingPayment.messages.reconcileError"));
        return;
      }

      setMessage(t("billingPayment.messages.payNotConfirmed"));
    } catch (error) {
      setMessage(friendlyErrorMessage(error, t));
    } finally {
      setPaymentChecking(false);
    }
  };

  return { paymentChecking, checkCurrentPaymentStatus };
}

function usePendingPayment(t, confirm, data, { isPlanDowngrade }, { getPlanPeriodUnit }) {
  const { clanId, setSelectedPayment, setPaymentDialog, loadBillingForClan, setMessage } = data;
  const [paymentActionLoading, setPaymentActionLoading] = useState(false);

  const handleCancelPendingPayment = async (payment) => {
    if (!payment?.id) {
      return;
    }

    const ok = await confirm({ message: t("billingPayment.messages.cancelConfirm"), tone: "danger" });

    if (!ok) {
      return;
    }

    try {
      setPaymentActionLoading(true);
      setMessage("");

      await cancelPendingPayment(payment.id);

      setSelectedPayment(null);
      setPaymentDialog(null);

      await loadBillingForClan(clanId);

      setMessage(t("billingPayment.messages.cancelSuccess"));
    } catch (error) {
      setMessage(friendlyErrorMessage(error, t));
    } finally {
      setPaymentActionLoading(false);
    }
  };

  const handlePaySelectedPayment = (payment) => {
    if (!payment) {
      return;
    }

    const status = String(payment.status || "").toLowerCase();

    if (status === "paid") {
      setMessage(t("billingPayment.status.paid"));
      return;
    }

    if (status !== "pending") {
      setMessage(t("billingPayment.status.ended"));
      return;
    }

    if (isPaymentExpired(payment)) {
      setMessage(t("billingPayment.messages.expiredAlert"));
      return;
    }

    if (isPlanDowngrade(payment.plan_code)) {
      setMessage(t("billingPayment.status.pendingDowngrade"));
      return;
    }

    setPaymentDialog(getSelectedPaymentDialog(payment, t, getPlanPeriodUnit));
  };

  return { paymentActionLoading, setPaymentActionLoading, handleCancelPendingPayment, handlePaySelectedPayment };
}

function getManualUpgradeHandler(t, confirm, data, { getPlanNameText }, purchaseQuantities) {
  const { clanId, setMessage, loadBillingForClan } = data;
  return async (plan) => {
    const ok = await confirm({ message: t("billingPayment.messages.upgradeTestConfirm", { id: clanId, name: getPlanNameText(plan) }) });
    if (!ok) return;
    try {
      setMessage("");
      await manualUpgradeClan(clanId, {
        plan_code: plan.code,
        period_quantity: getPlanPeriodQuantity(plan, purchaseQuantities),
      });
      await loadBillingForClan(clanId);
      setMessage(t("billingPayment.messages.upgradeTestSuccess", { id: clanId, name: getPlanNameText(plan) }));
    } catch (error) {
      setMessage(friendlyErrorMessage(error, t));
    }
  };
}

export default function useBillingPayments(t, confirm, data, status, labels) {
  const { clanId, isAdmin, loadBillingForClan, setMessage, setPaymentDialog, setSelectedPayment } = data;
  const { activePendingPayment, isPlanDowngrade } = status;
  const { getPlanNameText, getPlanPeriodUnit } = labels;
  const { paymentChecking, checkCurrentPaymentStatus } = usePaymentStatus(t, data);
  const {
    paymentActionLoading, setPaymentActionLoading, handleCancelPendingPayment, handlePaySelectedPayment,
  } = usePendingPayment(t, confirm, data, status, labels);
  const [purchaseQuantities, setPurchaseQuantities] = useState({});

  const handlePeriodQuantityChange = (planId, value) => {
    const next = getPurchaseQuantity(value);
    setPurchaseQuantities((current) => ({ ...current, [planId]: next }));
  };

  const showPendingPayment = (payment) => {
    setSelectedPayment(payment);
    handlePaySelectedPayment(payment);
    setMessage(t("billingPayment.messages.pendingExists"));
  };

  // Hỏi trước khi bỏ đơn đang chờ; trả false khi người dùng giữ đơn cũ.
  const replacePendingPayment = async (plan, periodQuantity) => {
    const ok = await confirm({ message: t("billingPayment.messages.replacePendingConfirm", {
        pending: activePendingPayment.plan_name || activePendingPayment.plan_code || "",
        plan: getPlanNameText(plan),
        quantity: periodQuantity,
        unit: getPlanPeriodUnit(plan),
      }) });
    if (!ok) {
      setSelectedPayment(activePendingPayment);
      return false;
    }

    setPaymentActionLoading(true);
    try {
      await cancelPendingPayment(activePendingPayment.id);
    } finally {
      setPaymentActionLoading(false);
    }
    // Đơn cũ đã hủy: cất mã QR và chi tiết của nó.
    setSelectedPayment(null);
    setPaymentDialog(null);
    return true;
  };

  const handleCreateSepayPayment = async (plan) => {
    try {
      setMessage("");
      const periodQuantity = getPlanPeriodQuantity(plan, purchaseQuantities);
      if (isPlanDowngrade(plan.code)) {
        setMessage(t("billingPayment.messages.downgradeError"));
        return;
      }
      if (activePendingPayment) {
        if (paymentMatchesPlanPurchase(activePendingPayment, plan, periodQuantity)) {
          showPendingPayment(activePendingPayment);
          return;
        }
        if (!(await replacePendingPayment(plan, periodQuantity))) return;
      }

      const result = await createSepayPayment(getPaymentPayload(isAdmin, clanId, plan, periodQuantity));
      await loadBillingForClan(clanId); // lịch sử có đơn vừa tạo, lần bấm mua sau mới biết đang có đơn chờ
      setPaymentDialog(getNewPaymentDialog(result, plan, periodQuantity, getPlanPeriodUnit));
    } catch (error) {
      await showCreateError(error);
    }
  };

  // Máy chủ từ chối vì đã có đơn chờ (tạo ở máy khác hoặc trang đang mở từ trước) thì mở đơn đó, không chỉ báo lỗi.
  const showCreateError = async (error) => {
    const pendingId = error?.status === 400 ? error.data?.payment?.id : null;
    const bundle = pendingId || activePendingPayment ? await loadBillingForClan(clanId) : null;
    const pending = pendingId && bundle?.payments.find((payment) => String(payment.id) === String(pendingId));
    if (pending) showPendingPayment(pending);
    else setMessage(friendlyErrorMessage(error, t));
  };

  return {
    paymentChecking, checkCurrentPaymentStatus, paymentActionLoading, handleCancelPendingPayment,
    handlePaySelectedPayment, purchaseQuantities, handlePeriodQuantityChange, handleCreateSepayPayment,
    handleManualUpgrade: getManualUpgradeHandler(t, confirm, data, labels, purchaseQuantities),
  };
}
