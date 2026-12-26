import { useTranslation } from "react-i18next";
import { useConfirm } from "../../../shared/components/confirmContext.js";
import { BillingHeader, CurrentPlan, PaymentHistory } from "../components/BillingOverview.jsx";
import { PaymentDetail, PaymentDialog } from "../components/PaymentDetail.jsx";
import PlanEditor from "../components/PlanEditor.jsx";
import BillingPlans from "../components/BillingPlans.jsx";
import useBillingData from "../hooks/useBillingData.js";
import useBillingPayments from "../hooks/useBillingPayments.js";
import usePlanEditor from "../hooks/usePlanEditor.js";
import { isSuccessMessage } from "../model/billingPlans.js";
import { getBillingLabels } from "../model/billingLabels.js";
import { getBillingStatus } from "../model/billingStatus.js";
import "./BillingPage.css";

function BillingMessage({ message }) {
  return (
    <section
      className={`billing-alert ${
        isSuccessMessage(message)
          ? "billing-alert--success"
          : "billing-alert--error"
      }`}
    >
      <span className="material-symbols-outlined">
        {isSuccessMessage(message)
          ? "check_circle"
          : "error"}
      </span>
      <div>{message}</div>
    </section>
  );
}

export default function BillingPage() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const data = useBillingData(t);
  const {
    loading, billing, billingLoading, clanId, isAdmin, adminClans, handleClanChange, message,
    payments, selectedPayment, setSelectedPayment, paymentDialog, setPaymentDialog, plans,
  } = data;
  const status = getBillingStatus(billing, payments);
  const labels = getBillingLabels(t);
  const editor = usePlanEditor(t, data);
  const actions = useBillingPayments(t, confirm, data, status, labels);

  if (loading) {
    return (
      <div className="billing-page billing-page--loading">
        <div className="billing-card billing-loading-card">
          <span className="material-symbols-outlined">hourglass_top</span>
          <h1>{t("billingPayment.messages.loading")}</h1>
          <p>{t("billingPayment.messages.loadingDesc")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="billing-page">
      <BillingHeader
        t={t} billing={billing} getPlanNameText={labels.getPlanNameText} isAdmin={isAdmin}
        clanId={clanId} adminClans={adminClans} handleClanChange={handleClanChange} billingLoading={billingLoading}
      />
      {billing && (
        <section className="billing-overview-grid">
          <CurrentPlan t={t} billing={billing} clanId={clanId} {...labels} />
          <PaymentHistory t={t} payments={payments} setSelectedPayment={setSelectedPayment} {...labels} />
        </section>
      )}

      {selectedPayment && (
        <PaymentDetail
          t={t} selectedPayment={selectedPayment} setSelectedPayment={setSelectedPayment}
          labels={labels} {...status} {...actions}
        />
      )}
      {paymentDialog && (
        <PaymentDialog
          t={t} paymentDialog={paymentDialog} setPaymentDialog={setPaymentDialog} {...labels} {...actions}
        />
      )}
      {message && <BillingMessage message={message} />}

      {isAdmin && <PlanEditor t={t} {...editor} />}

      <BillingPlans
        t={t} plans={plans} billing={billing} isAdmin={isAdmin} openEditPlanEditor={editor.openEditPlanEditor}
        {...status} {...labels} {...actions}
      />
    </div>
  );
}
