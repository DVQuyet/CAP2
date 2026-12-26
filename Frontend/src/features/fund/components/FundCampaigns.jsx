import { buttonLikeProps } from "../../../shared/utils/a11yClick";
import LoadingState from "../../../shared/components/LoadingState";
import ErrorState from "../../../shared/components/ErrorState";
import { formatCurrency } from "../model/fundLogic.js";
import { campaignCompletionRate, campaignProgressWidth } from "../model/clanFund.js";

function CampaignFilters({ t, filterYear, setFilterYear, filterMonth, setFilterMonth, years }) {
  return (
    <div className="section-header-v3">
      <h3 className="section-title">
        {filterMonth ? t("fund.campaigns.monthLabel", { month: filterMonth }) : t("fund.campaigns.title")}
        {filterYear && filterMonth ? `/${filterYear}` : filterYear ? ` ${t("common.year")} ${filterYear}` : ""}
      </h3>

      <div className="fund-filters">
        <div className="filter-item">
          <span className="material-symbols-outlined">calendar_today</span>
          <select aria-label={t("fund.modal.form.year")} value={filterYear} onChange={(e) => setFilterYear(e.target.value)}>
            <option value="">{t("fund.campaigns.allYears")}</option>
            {years.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>

        <div className="filter-item">
          <span className="material-symbols-outlined">filter_list</span>
          <select aria-label={t("vnCalendar.month")} value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)}>
            <option value="">{t("fund.campaigns.allMonths")}</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
              <option key={m} value={m}>{t("fund.campaigns.monthLabel", { month: m })}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}

export default function FundCampaigns({
  t, filterYear, setFilterYear, filterMonth, setFilterMonth, years,
  loading, loadError, loadData, filteredCampaigns, openCampaignLedger
}) {
  return (
    <section>
      <CampaignFilters
        t={t}
        filterYear={filterYear}
        setFilterYear={setFilterYear}
        filterMonth={filterMonth}
        setFilterMonth={setFilterMonth}
        years={years}
      />

      <div className="campaign-grid-v3 vertical-scroll">
        {loading ? (
          <LoadingState variant="cards" count={2} />
        ) : loadError ? (
          <ErrorState error={loadError} onRetry={loadData} />
        ) : filteredCampaigns.length ? (
          filteredCampaigns.map((c) => (
            <div {...buttonLikeProps}
              key={c.id}
              className="glass-card campaign-card-v3"
              onClick={() => openCampaignLedger(c)}
            >
              <div className="card-top">
                <span className="year-pill">{c.year}</span>
                <span className={`status-dot ${c.status}`}></span>
              </div>

              <h4>{c.name}</h4>

              <div className="progress-container-v3">
                <div
                  className="progress-bar-v3"
                  style={{
                    width: campaignProgressWidth(c)
                  }}
                ></div>
              </div>

              <div className="card-bottom">
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                  <span>{formatCurrency(c.collected_amount)}</span>
                  <span className="target-text">/ {formatCurrency(c.target_amount)}</span>
                </div>
              </div>
              <div className="campaign-stats-mini" style={{ marginTop: '8px', fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#e74c3c' }}>
                  <span>{t("fund.campaigns.spent")}:</span>
                  <strong>{formatCurrency(c.spent_amount)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#27ae60', borderTop: '1px solid rgba(0,0,0,0.05)', paddingTop: '4px' }}>
                  <span>{t("fund.campaigns.balance")}:</span>
                  <strong>{formatCurrency(c.balance)}</strong>
                </div>
              </div>

              <div className="campaign-card-footer">
                <div className="completion-rate">
                  <span>{t("fund.campaigns.completion")}:</span>
                  <strong>{campaignCompletionRate(c).toFixed(1)}%</strong>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="empty-state-card">{t("fund.campaigns.noCampaignFound")}</div>
        )}
      </div>
    </section>
  );
}
