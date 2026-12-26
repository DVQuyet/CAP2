import { useEffect, useRef } from "react";
import { formatDateTimeVN } from "../../../shared/utils/dateFormat";
import { getExpiryText } from "../model/billingExpiry.js";
import { formatMoney } from "../model/billingPlans.js";
import { isPaymentExpired } from "../model/billingStatus.js";

function PaymentInfo({ t, selectedPayment, getPlanNameText, getPeriodText, getStatusText, getProviderLabel }) {
  return (
    <div className="billing-info-list is-payment">
      <div>
        <span>{t("billingPayment.transactionDetail.orderCode")}</span>
        <strong>{selectedPayment.order_code || selectedPayment.id}</strong>
      </div>

      <div>
        <span>{t("billingPayment.transactionDetail.plan")}</span>
        <strong>
          {getPlanNameText(selectedPayment)}
        </strong>
      </div>

      <div>
        <span>{t("billingPayment.transactionDetail.amount")}</span>
        <strong>{formatMoney(selectedPayment.amount_vnd)}</strong>
      </div>

      <div>
        <span>{t("billingPayment.periodPurchased")}</span>
        <strong>{getPeriodText(selectedPayment)}</strong>
      </div>

      <div>
        <span>{t("billingPayment.periodExpires")}</span>
        <strong>{getExpiryText(selectedPayment, t)}</strong>
      </div>

      <div>
        <span>{t("billingPayment.transactionDetail.status")}</span>
        <strong>{getStatusText(selectedPayment.status)}</strong>
      </div>

      <div>
        <span>{t("billingPayment.transactionDetail.createdAt")}</span>
        <strong>
          {selectedPayment.created_at
            ? formatDateTimeVN(selectedPayment.created_at)
            : t("billingPayment.history.unknown")}
        </strong>
      </div>

      <div>
        <span>{t("billingPayment.transactionDetail.paidAt")}</span>
        <strong>
          {selectedPayment.paid_at
            ? formatDateTimeVN(selectedPayment.paid_at)
            : t("billingPayment.history.unpaid")}
        </strong>
      </div>

      <div>
        <span>{t("billingPayment.transactionDetail.email")}</span>
        <strong>{selectedPayment.payer_email || t("billingPayment.history.unknown")}</strong>
      </div>

      <div>
        <span>{t("billingPayment.transactionDetail.provider")}</span>
        <strong>{getProviderLabel(selectedPayment.provider)}</strong>
      </div>
    </div>
  );
}

export function PaymentDetail({
  t, selectedPayment, setSelectedPayment, labels, getPaymentStatusText, isPlanDowngrade,
  paymentActionLoading, handlePaySelectedPayment, handleCancelPendingPayment,
}) {
  const { getPlanNameText } = labels;
  const status = String(selectedPayment.status || "").toLowerCase();
  return (
    <section className="billing-card billing-transaction-detail">
      <div className="billing-card-head">
        <div>
          <span className="billing-kicker">{t("billingPayment.transactionDetail.title")}</span>
          <h2>
            {getPlanNameText(selectedPayment)}
          </h2>
        </div>

        <button
          type="button"
          className="billing-secondary-btn"
          onClick={() => setSelectedPayment(null)}
        >
          {t("common.close")}
        </button>
      </div>

      <PaymentInfo t={t} selectedPayment={selectedPayment} {...labels} />

      <div className="billing-transaction-note">
        {getPaymentStatusText(selectedPayment, t)}
      </div>

      <div className="billing-actions-row">
        <button
          type="button"
          className="billing-primary-btn"
          disabled={
            paymentActionLoading ||
            status !== "pending" ||
            isPaymentExpired(selectedPayment) ||
            isPlanDowngrade(selectedPayment.plan_code)
          }
          onClick={() => handlePaySelectedPayment(selectedPayment)}
        >
          {status === "paid"
            ? t("billingPayment.transactionDetail.actions.paid")
            : isPaymentExpired(selectedPayment)
              ? t(`billingPayment.transactionDetail.actions.${status === "pending" ? "expired" : "cancelled"}`)
              : isPlanDowngrade(selectedPayment.plan_code)
                ? t("billingPayment.transactionDetail.actions.cannotDowngrade")
                : t("billingPayment.transactionDetail.actions.payNow")}
        </button>

        {status === "pending" &&
          !isPaymentExpired(selectedPayment) && (
            <button
              type="button"
              className="billing-danger-btn"
              disabled={paymentActionLoading}
              onClick={() => handleCancelPendingPayment(selectedPayment)}
            >
              {paymentActionLoading ? t("common.submitting") : t("billingPayment.transactionDetail.actions.cancel")}
            </button>
          )}
      </div>
    </section>
  );
}

export function PaymentDialog({
  t, paymentDialog, setPaymentDialog, getPlanNameText, getPeriodText, getStatusText,
  checkCurrentPaymentStatus, paymentChecking,
}) {
  // Khung mã QR nằm phía trên danh sách gói: không cuộn tới thì bấm mua xong không thấy gì đổi.
  const sectionRef = useRef(null);
  useEffect(() => { sectionRef.current?.scrollIntoView({ block: "center" }); }, [paymentDialog.orderCode]);
  return (
    <section ref={sectionRef} className="billing-card billing-payment-dialog">
      <div className="billing-card-head">
        <div>
          <span className="billing-kicker">{t("billingPayment.paymentDialog.title")}</span>
          <h2>{getPlanNameText(paymentDialog.plan)}</h2>
        </div>
        <span className="billing-status-badge">{getStatusText(paymentDialog.status)}</span>
      </div>

      <div className="billing-payment-content">
        <div>
          <div className="billing-info-list is-payment">
            <div><span>{t("billingPayment.paymentDialog.amount")}</span><strong>{formatMoney(paymentDialog.amountVnd)}</strong></div>
            <div><span>{t("billingPayment.periodPurchased")}</span><strong>{getPeriodText(paymentDialog.plan, paymentDialog.periodQuantity)}</strong></div>
            <div><span>{t("billingPayment.paymentDialog.content")}</span><strong>{paymentDialog.transferContent}</strong></div>
            <div><span>{t("billingPayment.paymentDialog.recipient")}</span><strong>{paymentDialog.bankAccount || t("billingPayment.paymentDialog.notConfigured")} - {paymentDialog.accountName || t("billingPayment.paymentDialog.notConfigured")}</strong></div>
          </div>
          <div className="billing-actions-row">
            <button type="button" className="billing-primary-btn" onClick={checkCurrentPaymentStatus} disabled={paymentChecking}>
              {paymentChecking ? t("billingPayment.paymentDialog.checking") : t("billingPayment.paymentDialog.verify")}
            </button>
            <button type="button" className="billing-secondary-btn" onClick={() => setPaymentDialog(null)}>
              {t("common.close")}
            </button>
          </div>
        </div>
        {paymentDialog.qrUrl ? (
          <div className="billing-qr-box">
            <img src={paymentDialog.qrUrl} alt={t("billingPayment.qrAlt")} />
            <span>{t("billingPayment.paymentDialog.scanQR")}</span>
          </div>
        ) : (
          <div className="billing-qr-box is-empty">{t("billingPayment.paymentDialog.qrError")}</div>
        )}
      </div>
    </section>
  );
}
