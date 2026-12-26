function PlanFields({ t, planForm, updatePlanFormField }) {
  return (
    <>
      <label>
        {t("billingPayment.admin.code")}
        <input
          value={planForm.code}
          onChange={(event) => updatePlanFormField("code", event.target.value)}
          placeholder={t("billingPayment.admin.codePlaceholder")}
          required
        />
      </label>
      <label>
        {t("billingPayment.admin.name")}
        <input
          value={planForm.name}
          onChange={(event) => updatePlanFormField("name", event.target.value)}
          placeholder={t("billingPayment.admin.namePlaceholder")}
          required
        />
      </label>
      <label>
        {t("billingPayment.admin.priceVnd")}
        <input
          type="number"
          min="0"
          value={planForm.price_vnd}
          onChange={(event) => updatePlanFormField("price_vnd", event.target.value)}
          required
        />
      </label>
      <label>
        {t("billingPayment.admin.cycle")}
        <select
          value={planForm.billing_cycle}
          onChange={(event) => updatePlanFormField("billing_cycle", event.target.value)}
        >
          <option value="free">{t("billingPayment.admin.cycleFree")}</option>
          <option value="monthly">{t("billingPayment.admin.cycleMonthly")}</option>
          <option value="yearly">{t("billingPayment.admin.cycleYearly")}</option>
          {planForm.billing_cycle === "lifetime" && <option value="lifetime">{t("billingPayment.admin.cycleLifetime")}</option>}
        </select>
      </label>
    </>
  );
}

function PlanLimits({ t, planForm, updatePlanFormField }) {
  return (
    <>
      <label>
        {t("billingPayment.admin.personLimit")}
        <input
          type="number"
          min="0"
          value={planForm.person_limit}
          onChange={(event) => updatePlanFormField("person_limit", event.target.value)}
          required
        />
      </label>
      <label>
        {t("billingPayment.admin.accountLimit")}
        <input
          type="number"
          min="0"
          value={planForm.account_limit}
          onChange={(event) => updatePlanFormField("account_limit", event.target.value)}
          required
        />
      </label>
      <label className="billing-plan-form-wide">
        {t("billingPayment.admin.description")}
        <textarea
          rows={3}
          value={planForm.description}
          onChange={(event) => updatePlanFormField("description", event.target.value)}
          placeholder={t("billingPayment.admin.descriptionPlaceholder")}
        />
      </label>
      <label className="billing-plan-active-check">
        <input
          type="checkbox"
          checked={Boolean(planForm.is_active)}
          onChange={(event) => updatePlanFormField("is_active", event.target.checked)}
        />
        {t("billingPayment.admin.active")}
      </label>
    </>
  );
}

export default function PlanEditor({
  t, planEditorOpen, editingPlan, planForm, planSaving, openCreatePlanEditor,
  closePlanEditor, updatePlanFormField, handleSavePlan,
}) {
  return (
    <section className="billing-card billing-admin-plan-manager">
      <div className="billing-card-head">
        <div>
          <span className="billing-kicker">{t("billingPayment.admin.kicker")}</span>
          <h2>{t("billingPayment.admin.title")}</h2>
        </div>
        <button type="button" className="billing-primary-btn" onClick={openCreatePlanEditor}>
          <span className="material-symbols-outlined">add</span>
          {t("billingPayment.admin.addPlan")}
        </button>
      </div>

      {planEditorOpen && (
        <form className="billing-plan-form" onSubmit={handleSavePlan}>
          <div className="billing-plan-form-grid">
            <PlanFields t={t} planForm={planForm} updatePlanFormField={updatePlanFormField} />
            <PlanLimits t={t} planForm={planForm} updatePlanFormField={updatePlanFormField} />
          </div>
          <div className="billing-actions-row">
            <button type="submit" className="billing-primary-btn" disabled={planSaving}>
              {planSaving ? t("common.saving") : editingPlan ? t("billingPayment.admin.saveChanges") : t("billingPayment.admin.addPlan")}
            </button>
            <button type="button" className="billing-secondary-btn" onClick={closePlanEditor} disabled={planSaving}>
              {t("common.cancel")}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
