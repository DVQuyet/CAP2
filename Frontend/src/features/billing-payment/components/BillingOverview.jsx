import { buttonLikeProps } from "../../../shared/utils/a11yClick";
import { formatDateTimeVN, formatDateVN } from "../../../shared/utils/dateFormat";
import { formatMoney, getClanName, getUsagePercentages } from "../model/billingPlans.js";

export function BillingHeader({ t, billing, getPlanNameText, isAdmin, clanId, adminClans, handleClanChange, billingLoading }) {
  return (
    <>
      <section className="billing-hero">
        <div>
          <span className="billing-kicker">{t("billingPayment.hero.kicker")}</span>
          <h1>{t("billingPayment.hero.title")}</h1>
          <p>{t("billingPayment.hero.subtitle")}</p>
        </div>
        {billing && (
          <div className="billing-current-pill">
            <span>{t("billingPayment.currentPlan.title")}</span>
            <strong>{getPlanNameText(billing)}</strong>
          </div>
        )}
      </section>

      {isAdmin && (
        <section className="billing-alert billing-alert--admin">
          <span className="material-symbols-outlined">admin_panel_settings</span>
          <div>
            <strong>{t("billingPayment.alerts.adminTitle")}</strong>
            <p>{t("billingPayment.alerts.adminDesc")}</p>
            <label>{t("billingPayment.alerts.adminSelectClan")}</label>
            <select aria-label={t("billingPayment.alerts.adminSelectClan")} value={clanId || ""} onChange={handleClanChange}>
              {adminClans.map((clan) => (
                <option key={clan.id} value={clan.id}>
                  #{clan.id} - {getClanName(clan)}
                </option>
              ))}
            </select>
          </div>
        </section>
      )}

      {!isAdmin && (
        <section className="billing-alert billing-alert--pay">
          <span className="material-symbols-outlined">qr_code_2</span>
          <div>
            <strong>{t("billingPayment.alerts.payReadyTitle")}</strong>
            <p>{t("billingPayment.alerts.payReadyDesc")}</p>
          </div>
        </section>
      )}


      {billingLoading && (
        <section className="billing-alert billing-alert--loading">
          <span className="material-symbols-outlined">sync</span>
          <div>{t("billingPayment.alerts.loadingBilling")}</div>
        </section>
      )}
    </>
  );
}

export function CurrentPlan({ t, billing, clanId, getPlanNameText, getStatusText }) {
  const { usagePeoplePercent, usageAccountsPercent } = getUsagePercentages(billing);
  return (
    <article className="billing-card billing-current-card">
      <div className="billing-card-head">
        <div>
          <span className="billing-kicker">{t("billingPayment.currentPlan.title")}</span>
          <h2>{getPlanNameText(billing)}</h2>
        </div>
        <span className="billing-status-badge">{getStatusText(billing.status)}</span>
      </div>

      <div className="billing-info-list">
        <div>
          <span>{t("billingPayment.currentPlan.clanId")}</span>
          <strong>#{clanId}</strong>
        </div>
        <div>
          <span>{t("billingPayment.currentPlan.expiresAt")}</span>
          <strong>
            {billing.expires_at
              ? formatDateVN(billing.expires_at)
              : t("billingPayment.currentPlan.unlimited")}
          </strong>
        </div>
      </div>

      <div className="billing-usage-block">
        <div className="billing-usage-title">
          <span>{t("billingPayment.currentPlan.records")}</span>
          <strong>
            {billing.current_people} / {billing.person_limit}
          </strong>
        </div>
        <div className="billing-progress">
          <span style={{ width: `${usagePeoplePercent}%` }} />
        </div>
      </div>

      <div className="billing-usage-block">
        <div className="billing-usage-title">
          <span>{t("billingPayment.currentPlan.accounts")}</span>
          <strong>
            {billing.current_accounts} / {billing.account_limit}
          </strong>
        </div>
        <div className="billing-progress">
          <span style={{ width: `${usageAccountsPercent}%` }} />
        </div>
      </div>

      {(billing.is_person_limit_reached || billing.is_account_limit_reached) && (
        <div className="billing-limit-warning">
          <span className="material-symbols-outlined">warning</span>
          <span>
            {t("billingPayment.currentPlan.limitReached")}
          </span>
        </div>
      )}
    </article>
  );
}

export function PaymentHistory({
  t, payments, setSelectedPayment, getPlanNameText, getProviderLabel, getPlanPeriodUnit, getStatusText,
}) {
  return (
    <article className="billing-card billing-history-card">
      <div className="billing-card-head">
        <div>
          <span className="billing-kicker">{t("billingPayment.transactionDetail.title")}</span>
          <h2>{t("billingPayment.history.title")}</h2>
        </div>
        <span className="billing-count-pill">{t("billingPayment.history.count", { count: payments.length })}</span>
      </div>

      {payments.length === 0 ? (
        <div className="billing-empty-state">
          <span className="material-symbols-outlined">receipt_long</span>
          <p>{t("billingPayment.history.noTransactions")}</p>
        </div>
      ) : (
        <div className="billing-payment-list">
          {payments.map((payment) => (
            <div {...buttonLikeProps}
              className="billing-payment-row"
              key={payment.id}
              onClick={() => setSelectedPayment(payment)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setSelectedPayment(payment);
                }
              }}
              role="button"
              tabIndex={0}
            >
              <div>
                <strong>
                  {getPlanNameText(payment)}
                </strong>
                <span>
                  {payment.payer_email || t("billingPayment.history.unknown")} ·{" "}
                  {getProviderLabel(payment.provider)} · {payment.period_quantity || 1} {getPlanPeriodUnit(payment)}
                </span>
              </div>

              <div className="billing-payment-meta">
                <strong>{formatMoney(payment.amount_vnd)}</strong>
                <span>
                  {payment.paid_at
                    ? formatDateTimeVN(payment.paid_at)
                    : t("billingPayment.history.unpaid")}
                </span>
              </div>

              <span
                className={`billing-payment-status is-${String(
                  payment.status || "pending"
                ).toLowerCase()}`}
              >
                {getStatusText(payment.status)}
              </span>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
