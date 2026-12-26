import { formatMoney, getPlanPeriodQuantity, getPlanTotalAmount } from "../model/billingPlans.js";

function PlanActions({
  t, isAdmin, plan, isCurrent, hasActivePending, isDowngrade, openEditPlanEditor,
  handleManualUpgrade, handleCreateSepayPayment,
}) {
  return (
    <>
      {isAdmin && (
        <button
          type="button"
          className="billing-secondary-btn billing-edit-plan-btn"
          onClick={() => openEditPlanEditor(plan)}
        >
          {t("billingPayment.admin.editPlan")}
        </button>
      )}

      {isCurrent ? (
        <button type="button" className="billing-disabled-btn" disabled>{t("billingPayment.plans.current")}</button>
      ) : isAdmin ? (
        <button
          type="button"
          className="billing-primary-btn"
          onClick={() => handleManualUpgrade(plan)}
        >
          {t("billingPayment.plans.upgradeTest")}
        </button>
      ) : (
        <button
          type="button"
          className="billing-primary-btn"
          disabled={hasActivePending || isDowngrade}
          onClick={() => handleCreateSepayPayment(plan)}
        >
          {hasActivePending
            ? t("billingPayment.plans.pending")
            : isDowngrade
              ? t("billingPayment.plans.cannotDowngrade")
              : t("billingPayment.plans.upgradeNow")}
        </button>
      )}
    </>
  );
}

export default function BillingPlans({
  t, plans, billing, isAdmin, activePendingPayment, isPlanDowngrade, getPlanNameText,
  getPlanDescriptionText, getPlanPeriodUnit, purchaseQuantities, handlePeriodQuantityChange,
  openEditPlanEditor, handleManualUpgrade, handleCreateSepayPayment,
}) {
  return (
    <section className="billing-plans-section">
      <div className="billing-section-title page-heading-on-dark">
        <span className="billing-kicker">{t("billingPayment.plans.title")}</span>
        <h2>{t("billingPayment.plans.subtitle")}</h2>
      </div>
      <div className="billing-plan-grid">
        {plans.map((plan) => {
          const isCurrent = billing?.plan_code === plan.code;
          const isDowngrade = isPlanDowngrade(plan.code);
          const hasActivePending = Boolean(activePendingPayment);
          const isFeatured = String(plan.code || "").toLowerCase().includes("pro") || String(plan.name || "").toLowerCase().includes("pro");

          return (
            <article key={plan.id} className={`billing-plan-card ${isCurrent ? "is-current" : ""} ${isFeatured ? "is-featured" : ""}`}>
              {isCurrent && <span className="billing-plan-ribbon">{t("billingPayment.plans.current")}</span>}
              {isFeatured && !isCurrent && <span className="billing-plan-ribbon is-featured-ribbon">{t("billingPayment.plans.featured")}</span>}
              <h3>{getPlanNameText(plan)}</h3>
              <p>{getPlanDescriptionText(plan)}</p>
              <div className="billing-plan-price">
                <strong>{formatMoney(plan.price_vnd)}</strong>
                {plan.billing_cycle === "monthly" ? <span>{t("billingPayment.plans.monthly")}</span> : null}
              </div>
              {String(plan.billing_cycle || "").toLowerCase() !== "free" && (
                <div className="billing-period-picker">
                  <label>
                    <span>{t("billingPayment.plans.periodsToBuy", { unit: getPlanPeriodUnit(plan) })}</span>
                    <input
                      type="number"
                      min="1"
                      max="120"
                      value={getPlanPeriodQuantity(plan, purchaseQuantities)}
                      onChange={(event) => handlePeriodQuantityChange(plan.id, event.target.value)}
                    />
                  </label>
                  <strong>
                    {t("billingPayment.plans.total", { amount: formatMoney(getPlanTotalAmount(plan, purchaseQuantities)) })}
                  </strong>
                </div>
              )}
              <ul>
                <li><span className="material-symbols-outlined">account_tree</span>{plan.person_limit} {t("billingPayment.plans.recordsUnit")}</li>
                <li><span className="material-symbols-outlined">group</span>{plan.account_limit} {t("billingPayment.plans.accountsUnit")}</li>
                {isAdmin && <li><span className="material-symbols-outlined">toggle_on</span>{plan.is_active === 0 ? t("billingPayment.admin.hidden") : t("billingPayment.admin.active")}</li>}
              </ul>

              <PlanActions
                t={t} isAdmin={isAdmin} plan={plan} isCurrent={isCurrent}
                hasActivePending={hasActivePending} isDowngrade={isDowngrade}
                openEditPlanEditor={openEditPlanEditor} handleManualUpgrade={handleManualUpgrade}
                handleCreateSepayPayment={handleCreateSepayPayment}
              />
            </article>
          );
        })}
      </div>
    </section>
  );
}
